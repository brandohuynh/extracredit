import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getAnalysisResults, triggerAnalysis } from '@/lib/supabase';
import { AnalysisResults, BodyAnalysisResult, BodyShapeType } from '@/types';

const SHAPE_DESCRIPTIONS: Record<BodyShapeType, { icon: string; description: string }> = {
  rectangle: {
    icon: 'square-outline',
    description: 'Balanced proportions with shoulders and hips of similar width. Your waist is less defined, creating a streamlined silhouette.',
  },
  triangle: {
    icon: 'triangle-outline',
    description: 'Your hips are wider than your shoulders, with weight carried in the lower body. A common and beautiful body shape.',
  },
  inverted_triangle: {
    icon: 'triangle',
    description: 'Broader shoulders tapering to narrower hips. Often associated with athletic builds.',
  },
  hourglass: {
    icon: 'hourglass-outline',
    description: 'Well-balanced shoulders and hips with a defined waist. Classic proportions.',
  },
  oval: {
    icon: 'ellipse-outline',
    description: 'Fuller midsection with slimmer legs and arms. Weight is carried primarily around the middle.',
  },
  diamond: {
    icon: 'diamond-outline',
    description: 'Narrow shoulders and hips with a wider midsection. A distinctive shape with unique styling opportunities.',
  },
  athletic: {
    icon: 'fitness-outline',
    description: 'Muscular, toned build with defined shoulders and minimal curves. Strong and fit appearance.',
  },
  undefined: {
    icon: 'help-circle-outline',
    description: 'Could not determine body shape with confidence. This may be due to image quality or positioning.',
  },
};

export default function ResultsScreen() {
  const { photoSetId } = useLocalSearchParams<{ photoSetId?: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [results, setResults] = useState<AnalysisResults | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchResults = useCallback(async () => {
    if (!photoSetId) {
      setLoading(false);
      return;
    }

    try {
      const data = await getAnalysisResults(photoSetId);

      if (!data) {
        // No results yet, trigger analysis
        const triggered = await triggerAnalysis(photoSetId);
        if (!triggered) {
          setError('Failed to start analysis. Please try again.');
        }
        // Poll for results
        setTimeout(fetchResults, 3000);
        return;
      }

      setResults(data);

      if (data.status === 'pending' || data.status === 'processing') {
        // Still processing, poll again
        setTimeout(fetchResults, 3000);
      }
    } catch (err) {
      console.error('Fetch results error:', err);
      setError('Failed to load results. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [photoSetId]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchResults();
  }, [fetchResults]);

  // No photoSetId - show empty state
  if (!photoSetId) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="analytics-outline" size={80} color="#ccc" />
        <Text style={styles.emptyTitle}>No Analysis Selected</Text>
        <Text style={styles.emptyText}>
          Upload photos to get your body analysis results
        </Text>
        <TouchableOpacity
          style={styles.uploadButton}
          onPress={() => router.push('/(tabs)')}
        >
          <Text style={styles.uploadButtonText}>Upload Photos</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Loading state
  if (loading && !results) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading results...</Text>
      </View>
    );
  }

  // Error state
  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="alert-circle-outline" size={80} color="#ff3b30" />
        <Text style={styles.errorTitle}>Something went wrong</Text>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchResults}>
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Processing state
  if (results?.status === 'pending' || results?.status === 'processing') {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.analyzingTitle}>Analyzing Your Photos</Text>
        <Text style={styles.analyzingText}>
          Our AI is processing your images. This usually takes 30-60 seconds.
        </Text>
        <View style={styles.progressSteps}>
          <View style={styles.progressStep}>
            <Ionicons
              name={results.status === 'pending' ? 'ellipse' : 'checkmark-circle'}
              size={24}
              color={results.status === 'pending' ? '#007AFF' : '#34C759'}
            />
            <Text style={styles.progressStepText}>Uploading images</Text>
          </View>
          <View style={styles.progressStep}>
            <Ionicons
              name={results.status === 'processing' ? 'ellipse' : 'ellipse-outline'}
              size={24}
              color={results.status === 'processing' ? '#007AFF' : '#ccc'}
            />
            <Text style={styles.progressStepText}>Detecting body landmarks</Text>
          </View>
          <View style={styles.progressStep}>
            <Ionicons name="ellipse-outline" size={24} color="#ccc" />
            <Text style={styles.progressStepText}>Calculating measurements</Text>
          </View>
          <View style={styles.progressStep}>
            <Ionicons name="ellipse-outline" size={24} color="#ccc" />
            <Text style={styles.progressStepText}>Generating results</Text>
          </View>
        </View>
      </View>
    );
  }

  // Failed state
  if (results?.status === 'failed') {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="close-circle-outline" size={80} color="#ff3b30" />
        <Text style={styles.errorTitle}>Analysis Failed</Text>
        <Text style={styles.errorText}>
          We couldn't analyze your photos. This might be due to image quality or positioning issues.
        </Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={() => router.push('/(tabs)')}
        >
          <Text style={styles.retryButtonText}>Try New Photos</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Results display
  const analysisResult = results?.result_json as BodyAnalysisResult | null;

  if (!analysisResult) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Processing results...</Text>
      </View>
    );
  }

  const { measurements, proportions, bodyShape, confidence, recommendations } = analysisResult;
  const shapeInfo = SHAPE_DESCRIPTIONS[bodyShape.primary];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Body Shape Card */}
      <View style={styles.mainCard}>
        <View style={styles.shapeHeader}>
          <Ionicons
            name={shapeInfo.icon as any}
            size={60}
            color="#007AFF"
          />
          <View style={styles.shapeInfo}>
            <Text style={styles.shapeLabel}>Your Body Shape</Text>
            <Text style={styles.shapeName}>
              {bodyShape.primary.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}
            </Text>
            {bodyShape.secondary && (
              <Text style={styles.shapeSecondary}>
                with {bodyShape.secondary.replace('_', ' ')} characteristics
              </Text>
            )}
          </View>
        </View>
        <Text style={styles.shapeDescription}>{shapeInfo.description}</Text>
        <View style={styles.confidenceBadge}>
          <Ionicons name="shield-checkmark" size={16} color="#34C759" />
          <Text style={styles.confidenceText}>
            {confidence.overall}% confidence
          </Text>
        </View>
      </View>

      {/* Proportions Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Body Proportions</Text>

        {proportions.shoulderToHipRatio && (
          <View style={styles.ratioItem}>
            <Text style={styles.ratioLabel}>Shoulder to Hip Ratio</Text>
            <Text style={styles.ratioValue}>
              {proportions.shoulderToHipRatio.toFixed(2)}
            </Text>
            <View style={styles.ratioBar}>
              <View
                style={[
                  styles.ratioFill,
                  { width: `${Math.min(proportions.shoulderToHipRatio * 50, 100)}%` },
                ]}
              />
            </View>
          </View>
        )}

        {proportions.waistToHipRatio && (
          <View style={styles.ratioItem}>
            <Text style={styles.ratioLabel}>Waist to Hip Ratio</Text>
            <Text style={styles.ratioValue}>
              {proportions.waistToHipRatio.toFixed(2)}
            </Text>
            <View style={styles.ratioBar}>
              <View
                style={[
                  styles.ratioFill,
                  { width: `${Math.min(proportions.waistToHipRatio * 100, 100)}%` },
                ]}
              />
            </View>
          </View>
        )}

        {proportions.torsoToLegRatio && (
          <View style={styles.ratioItem}>
            <Text style={styles.ratioLabel}>Torso to Leg Ratio</Text>
            <Text style={styles.ratioValue}>
              {proportions.torsoToLegRatio.toFixed(2)}
            </Text>
            <View style={styles.ratioBar}>
              <View
                style={[
                  styles.ratioFill,
                  { width: `${Math.min(proportions.torsoToLegRatio * 100, 100)}%` },
                ]}
              />
            </View>
          </View>
        )}
      </View>

      {/* Recommendations Card */}
      {recommendations && recommendations.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Style Recommendations</Text>
          {recommendations.map((rec, index) => (
            <View key={index} style={styles.recommendationItem}>
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              <Text style={styles.recommendationText}>{rec}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Disclaimer */}
      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={20} color="#999" />
        <Text style={styles.disclaimerText}>
          These results are estimates based on photo analysis and should not be used for medical purposes. Body shape classifications are for style guidance only.
        </Text>
      </View>

      {/* Action Buttons */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => router.push('/(tabs)')}
        >
          <Ionicons name="camera" size={20} color="#007AFF" />
          <Text style={styles.secondaryButtonText}>New Analysis</Text>
        </TouchableOpacity>
      </View>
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
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
    backgroundColor: '#f5f5f5',
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 20,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  uploadButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  uploadButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 20,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  retryButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  analyzingTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 24,
    marginBottom: 8,
  },
  analyzingText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 32,
  },
  progressSteps: {
    width: '100%',
  },
  progressStep: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  progressStepText: {
    marginLeft: 12,
    fontSize: 16,
    color: '#333',
  },
  mainCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  shapeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  shapeInfo: {
    marginLeft: 16,
    flex: 1,
  },
  shapeLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  shapeName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
  },
  shapeSecondary: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  shapeDescription: {
    fontSize: 16,
    color: '#666',
    lineHeight: 24,
    marginBottom: 16,
  },
  confidenceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  confidenceText: {
    marginLeft: 6,
    color: '#34C759',
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 16,
  },
  ratioItem: {
    marginBottom: 16,
  },
  ratioLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  ratioValue: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  ratioBar: {
    height: 8,
    backgroundColor: '#E5E5EA',
    borderRadius: 4,
    overflow: 'hidden',
  },
  ratioFill: {
    height: '100%',
    backgroundColor: '#007AFF',
    borderRadius: 4,
  },
  recommendationItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  recommendationText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 15,
    color: '#333',
    lineHeight: 22,
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#f0f0f0',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  disclaimerText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 13,
    color: '#666',
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  secondaryButtonText: {
    marginLeft: 8,
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
