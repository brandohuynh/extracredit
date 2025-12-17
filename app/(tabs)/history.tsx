import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/AuthContext';
import { supabase, deletePhotoSet } from '@/lib/supabase';
import { PhotoSet, AnalysisResults } from '@/types';

interface HistoryItem extends PhotoSet {
  analysis_results?: AnalysisResults[];
}

export default function HistoryScreen() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user } = useAuth();
  const router = useRouter();

  const fetchHistory = useCallback(async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('photo_sets')
        .select(`
          *,
          analysis_results (*)
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Fetch history error:', error);
        return;
      }

      setItems(data || []);
    } catch (err) {
      console.error('Fetch history error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchHistory();
  }, [fetchHistory]);

  const handleDelete = (item: HistoryItem) => {
    Alert.alert(
      'Delete Analysis',
      'Are you sure you want to delete this analysis? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const success = await deletePhotoSet(item.id);
            if (success) {
              setItems((prev) => prev.filter((i) => i.id !== item.id));
            } else {
              Alert.alert('Error', 'Failed to delete. Please try again.');
            }
          },
        },
      ]
    );
  };

  const getStatusInfo = (item: HistoryItem) => {
    const analysis = item.analysis_results?.[0];

    if (item.status === 'completed' && analysis?.status === 'completed') {
      const result = analysis.result_json as any;
      return {
        icon: 'checkmark-circle',
        color: '#34C759',
        text: result?.bodyShape?.primary?.replace('_', ' ') || 'Completed',
      };
    }

    if (item.status === 'analyzing' || analysis?.status === 'processing') {
      return {
        icon: 'hourglass',
        color: '#FF9500',
        text: 'Analyzing...',
      };
    }

    if (item.status === 'failed' || analysis?.status === 'failed') {
      return {
        icon: 'close-circle',
        color: '#FF3B30',
        text: 'Failed',
      };
    }

    return {
      icon: 'ellipse-outline',
      color: '#8E8E93',
      text: 'Pending',
    };
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const renderItem = ({ item }: { item: HistoryItem }) => {
    const statusInfo = getStatusInfo(item);
    const hasResults = item.status === 'completed' && item.analysis_results?.[0]?.status === 'completed';

    return (
      <TouchableOpacity
        style={styles.historyItem}
        onPress={() => {
          if (hasResults) {
            router.push({
              pathname: '/(tabs)/results',
              params: { photoSetId: item.id },
            });
          }
        }}
        disabled={!hasResults}
      >
        <View style={styles.itemHeader}>
          <View style={styles.statusBadge}>
            <Ionicons
              name={statusInfo.icon as any}
              size={20}
              color={statusInfo.color}
            />
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.text}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={() => handleDelete(item)}
          >
            <Ionicons name="trash-outline" size={20} color="#FF3B30" />
          </TouchableOpacity>
        </View>

        <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>

        <View style={styles.itemFooter}>
          <View style={styles.retentionBadge}>
            <Ionicons
              name={item.retention_policy === 'ephemeral' ? 'timer-outline' : 'save-outline'}
              size={14}
              color="#666"
            />
            <Text style={styles.retentionText}>
              {item.retention_policy === 'ephemeral' ? 'Temporary' : 'Saved'}
            </Text>
          </View>
          {hasResults && (
            <View style={styles.viewResults}>
              <Text style={styles.viewResultsText}>View Results</Text>
              <Ionicons name="chevron-forward" size={16} color="#007AFF" />
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="time-outline" size={80} color="#ccc" />
        <Text style={styles.emptyTitle}>No History Yet</Text>
        <Text style={styles.emptyText}>
          Your past analyses will appear here
        </Text>
        <TouchableOpacity
          style={styles.uploadButton}
          onPress={() => router.push('/(tabs)')}
        >
          <Text style={styles.uploadButtonText}>Start Analysis</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      ItemSeparatorComponent={() => <View style={styles.separator} />}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: 16,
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
  historyItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  deleteButton: {
    padding: 8,
  },
  dateText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  retentionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  retentionText: {
    marginLeft: 4,
    fontSize: 12,
    color: '#666',
  },
  viewResults: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  viewResultsText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '500',
  },
  separator: {
    height: 12,
  },
});
