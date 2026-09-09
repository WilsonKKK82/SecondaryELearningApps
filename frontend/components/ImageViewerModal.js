import React, { useMemo } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import ImageViewer from 'react-native-image-zoom-viewer';

const BACKDROP_OPACITY = 0.55;

export default function ImageViewerModal({ visible, imageUrl, onClose }) {
  const imageUrls = useMemo(() => {
    if (!imageUrl) return [];
    return [
      {
        url: imageUrl,
        props: {
          source: { uri: imageUrl },
        },
      },
    ];
  }, [imageUrl]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlayRoot}>
        <Pressable style={styles.overlayBackdrop} onPress={onClose} />

        <View style={styles.viewerShell}>
          {imageUrls.length > 0 ? (
            <ImageViewer
              key={`${visible ? 'open' : 'closed'}-${imageUrl || 'none'}`}
              imageUrls={imageUrls}
              index={0}
              enableSwipeDown
              onSwipeDown={onClose}
              onCancel={onClose}
              backgroundColor="transparent"
              saveToLocalByLongPress={false}
              enableImageZoom
              doubleClickInterval={220}
              swipeDownThreshold={120}
              loadingRender={() => (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              )}
              renderIndicator={() => <View style={styles.indicatorSpacer} />}
            />
          ) : (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>No image to display</Text>
            </View>
          )}
        </View>

        <View style={styles.closeRow} pointerEvents="box-none">
          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: `rgba(0,0,0,${BACKDROP_OPACITY})`,
  },
  viewerShell: {
    width: '96%',
    height: '84%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  closeRow: {
    position: 'absolute',
    top: 48,
    right: 16,
  },
  closeButton: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  closeText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  indicatorSpacer: {
    width: 1,
    height: 1,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
});
