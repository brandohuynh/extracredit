import 'react-native-url-polyfill/dist/polyfill';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Supabase configuration
// Replace these with your actual Supabase project credentials
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'your-anon-key';

// Custom storage adapter using SecureStore for native, localStorage for web
const ExpoSecureStoreAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      return localStorage.getItem(key);
    }
    return await SecureStore.getItemAsync(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

// Create Supabase client with auth persistence
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Helper functions for common operations

export async function uploadPhoto(
  userId: string,
  photoSetId: string,
  angle: 'front' | 'side' | 'back',
  uri: string
): Promise<{ path: string } | null> {
  try {
    // Convert URI to blob
    const response = await fetch(uri);
    const blob = await response.blob();

    const fileName = `${userId}/${photoSetId}/${angle}_${Date.now()}.jpg`;

    const { data, error } = await supabase.storage
      .from('body-photos')
      .upload(fileName, blob, {
        contentType: 'image/jpeg',
        upsert: false,
      });

    if (error) {
      console.error('Upload error:', error);
      return null;
    }

    return { path: data.path };
  } catch (err) {
    console.error('Upload failed:', err);
    return null;
  }
}

export async function createPhotoSet(
  userId: string,
  retentionPolicy: 'ephemeral' | 'tracking'
): Promise<string | null> {
  const { data, error } = await supabase
    .from('photo_sets')
    .insert({
      user_id: userId,
      status: 'pending',
      retention_policy: retentionPolicy,
    })
    .select('id')
    .single();

  if (error) {
    console.error('Create photo set error:', error);
    return null;
  }

  return data.id;
}

export async function createPhotoRecord(
  photoSetId: string,
  userId: string,
  angle: 'front' | 'side' | 'back',
  storagePath: string
): Promise<boolean> {
  const { error } = await supabase
    .from('photos')
    .insert({
      photo_set_id: photoSetId,
      user_id: userId,
      angle,
      storage_path: storagePath,
    });

  if (error) {
    console.error('Create photo record error:', error);
    return false;
  }

  return true;
}

export async function updatePhotoSetStatus(
  photoSetId: string,
  status: 'pending' | 'uploaded' | 'analyzing' | 'completed' | 'failed'
): Promise<boolean> {
  const { error } = await supabase
    .from('photo_sets')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', photoSetId);

  if (error) {
    console.error('Update photo set status error:', error);
    return false;
  }

  return true;
}

export async function getAnalysisResults(photoSetId: string) {
  const { data, error } = await supabase
    .from('analysis_results')
    .select('*')
    .eq('photo_set_id', photoSetId)
    .single();

  if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
    console.error('Get analysis results error:', error);
    return null;
  }

  return data;
}

export async function triggerAnalysis(photoSetId: string): Promise<boolean> {
  // This would call a Supabase Edge Function
  // For now, create a pending analysis record
  const { data: photoSet } = await supabase
    .from('photo_sets')
    .select('user_id')
    .eq('id', photoSetId)
    .single();

  if (!photoSet) return false;

  const { error } = await supabase
    .from('analysis_results')
    .insert({
      photo_set_id: photoSetId,
      user_id: photoSet.user_id,
      status: 'pending',
    });

  if (error) {
    console.error('Trigger analysis error:', error);
    return false;
  }

  // TODO: Call Edge Function to start actual analysis
  // await supabase.functions.invoke('analyze-body', { body: { photoSetId } });

  return true;
}

export async function deletePhotoSet(photoSetId: string): Promise<boolean> {
  // Get photos to delete from storage
  const { data: photos } = await supabase
    .from('photos')
    .select('storage_path')
    .eq('photo_set_id', photoSetId);

  if (photos && photos.length > 0) {
    // Delete from storage
    const paths = photos.map(p => p.storage_path);
    await supabase.storage.from('body-photos').remove(paths);
  }

  // Delete records (cascades to photos and analysis_results)
  const { error } = await supabase
    .from('photo_sets')
    .delete()
    .eq('id', photoSetId);

  if (error) {
    console.error('Delete photo set error:', error);
    return false;
  }

  return true;
}
