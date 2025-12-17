import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  Switch,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/AuthContext';
import {
  createPhotoSet,
  uploadPhoto,
  createPhotoRecord,
  updatePhotoSetStatus,
} from '@/lib/supabase';
import { PhotoCapture } from '@/types';

type PhotoAngle = 'front' | 'side' | 'back';

const PHOTO_GUIDES: Record<PhotoAngle, { title: string; instruction: string }> = {
  front: {
    title: 'Front View',
    instruction: 'Stand facing the camera with arms relaxed at your sides',
  },
  side: {
    title: 'Side View',
    instruction: 'Turn 90° to your left, arms relaxed',
  },
  back: {
    title: 'Back View',
    instruction: 'Turn away from camera, arms relaxed at your sides',
  },
};

export default function UploadScreen() {
  const [photos, setPhotos] = useState<PhotoCapture>({
    front: null,
    side: null,
    back: null,
  });
  const [retentionPolicy, setRetentionPolicy] = useState<'ephemeral' | 'tracking'>('ephemeral');
  const [uploading, setUploading] = useState(false);
  const { user } = useAuth();
  const router = useRouter();

  const pickImage = async (angle: PhotoAngle) => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert(
        'Permission Required',
        'Please allow access to your photo library to select images.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPhotos((prev) => ({ ...prev, [angle]: result.assets[0].uri }));
    }
  };

  const takePhoto = async (angle: PhotoAngle) => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert(
        'Permission Required',
        'Please allow access to your camera to take photos.'
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPhotos((prev) => ({ ...prev, [angle]: result.assets[0].uri }));
    }
  };

  const showPhotoOptions = (angle: PhotoAngle) => {
    Alert.alert(
      PHOTO_GUIDES[angle].title,
      PHOTO_GUIDES[angle].instruction,
      [
        { text: 'Take Photo', onPress: () => takePhoto(angle) },
        { text: 'Choose from Library', onPress: () => pickImage(angle) },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const clearPhoto = (angle: PhotoAngle) => {
    setPhotos((prev) => ({ ...prev, [angle]: null }));
  };

  const allPhotosSelected = photos.front && photos.side && photos.back;

  const handleContinue = async () => {
    if (!allPhotosSelected || !user) {
      Alert.alert('Error', 'Please add all three photos before continuing.');
      return;
    }

    setUploading(true);

    try {
      // Create photo set
      const photoSetId = await createPhotoSet(user.id, retentionPolicy);
      if (!photoSetId) {
        throw new Error('Failed to create photo set');
      }

      // Upload all photos
      const angles: PhotoAngle[] = ['front', 'side', 'back'];
      for (const angle of angles) {
        const uri = photos[angle];
        if (!uri) continue;

        const uploadResult = await uploadPhoto(user.id, photoSetId, angle, uri);
        if (!uploadResult) {
          throw new Error(`Failed to upload ${angle} photo`);
        }

        const recordCreated = await createPhotoRecord(
          photoSetId,
          user.id,
          angle,
          uploadResult.path
        );
        if (!recordCreated) {
          throw new Error(`Failed to create record for ${angle} photo`);
        }
      }

      // Update status to uploaded
      await updatePhotoSetStatus(photoSetId, 'uploaded');

      // Navigate to results
      router.push({
        pathname: '/(tabs)/results',
        params: { photoSetId },
      });

      // Clear photos after successful upload
      setPhotos({ front: null, side: null, back: null });
    } catch (error) {
      console.error('Upload error:', error);
      Alert.alert(
        'Upload Failed',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const renderPhotoSlot = (angle: PhotoAngle) => {
    const photo = photos[angle];
    const guide = PHOTO_GUIDES[angle];

    return (
      <View style={styles.photoSlot} key={angle}>
        <Text style={styles.photoLabel}>{guide.title}</Text>
        {photo ? (
          <View style={styles.photoContainer}>
            <Image source={{ uri: photo }} style={styles.photo} />
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => clearPhoto(angle)}
            >
              <Ionicons name="close-circle" size={28} color="#ff3b30" />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addPhotoButton}
            onPress={() => showPhotoOptions(angle)}
          >
            <Ionicons name="camera-outline" size={40} color="#007AFF" />
            <Text style={styles.addPhotoText}>Add Photo</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Capture Your Photos</Text>
        <Text style={styles.subtitle}>
          Take or select 3 photos from different angles for accurate analysis
        </Text>
      </View>

      <View style={styles.photosGrid}>
        {(['front', 'side', 'back'] as PhotoAngle[]).map(renderPhotoSlot)}
      </View>

      <View style={styles.privacySection}>
        <View style={styles.privacyHeader}>
          <Ionicons name="shield-checkmark" size={24} color="#34C759" />
          <Text style={styles.privacyTitle}>Privacy Settings</Text>
        </View>

        <View style={styles.retentionToggle}>
          <View style={styles.retentionInfo}>
            <Text style={styles.retentionLabel}>
              {retentionPolicy === 'ephemeral' ? 'Delete After Analysis' : 'Keep for Progress Tracking'}
            </Text>
            <Text style={styles.retentionDescription}>
              {retentionPolicy === 'ephemeral'
                ? 'Photos will be deleted immediately after analysis'
                : 'Photos will be saved to track your progress over time'}
            </Text>
          </View>
          <Switch
            value={retentionPolicy === 'tracking'}
            onValueChange={(value) =>
              setRetentionPolicy(value ? 'tracking' : 'ephemeral')
            }
            trackColor={{ false: '#E5E5EA', true: '#34C759' }}
            thumbColor="#fff"
          />
        </View>
      </View>

      <View style={styles.tips}>
        <Text style={styles.tipsTitle}>Tips for Best Results</Text>
        <View style={styles.tipItem}>
          <Ionicons name="sunny-outline" size={20} color="#666" />
          <Text style={styles.tipText}>Use good, even lighting</Text>
        </View>
        <View style={styles.tipItem}>
          <Ionicons name="shirt-outline" size={20} color="#666" />
          <Text style={styles.tipText}>Wear form-fitting clothes</Text>
        </View>
        <View style={styles.tipItem}>
          <Ionicons name="body-outline" size={20} color="#666" />
          <Text style={styles.tipText}>Stand naturally with arms at sides</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[
          styles.continueButton,
          (!allPhotosSelected || uploading) && styles.continueButtonDisabled,
        ]}
        onPress={handleContinue}
        disabled={!allPhotosSelected || uploading}
      >
        {uploading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Text style={styles.continueButtonText}>Continue to Analysis</Text>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    lineHeight: 22,
  },
  photosGrid: {
    marginBottom: 24,
  },
  photoSlot: {
    marginBottom: 16,
  },
  photoLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  photoContainer: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  clearButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#fff',
    borderRadius: 14,
  },
  addPhotoButton: {
    height: 150,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#007AFF',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPhotoText: {
    marginTop: 8,
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '500',
  },
  privacySection: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  privacyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginLeft: 8,
  },
  retentionToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  retentionInfo: {
    flex: 1,
    marginRight: 16,
  },
  retentionLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 4,
  },
  retentionDescription: {
    fontSize: 13,
    color: '#666',
  },
  tips: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  tipsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  tipText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
  },
  continueButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  continueButtonDisabled: {
    backgroundColor: '#ccc',
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginRight: 8,
  },
});
