import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  X,
  FileText
} from 'lucide-react';

const DocumentViewerModal = ({ document: doc, initialPage = 1, onClose }) => {
  if (!doc) return null;

  const pages = Array.isArray(doc.pages) && doc.pages.length > 0 ? doc.pages : [];
  const totalPages = doc.pageCount || (pages.length > 0 ? pages.length : 1);
  const [currentPage, setCurrentPage] = useState(initialPage || 1);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setCurrentPage(initialPage || 1);
  }, [initialPage]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (onClose) onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        goToNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        goToPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, totalPages, onClose]);

  const goToPrev = () => {
    setCurrentPage((prev) => Math.max(1, prev - 1));
  };

  const goToNext = () => {
    setCurrentPage((prev) => Math.min(totalPages, prev + 1));
  };

  const currentPageObj = pages.find((p) => p.pageNumber === currentPage) || pages[currentPage - 1];
  const currentPreviewUrl = currentPageObj ? (currentPageObj.previewUrl || currentPageObj.url) : null;
  const originalUrl = doc.url || doc.originalUrl;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.94)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      {/* Top Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 24px',
          background: 'rgba(20, 20, 20, 0.95)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          color: '#fff',
          zIndex: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              background: 'rgba(239, 68, 68, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ef4444'
            }}
          >
            <FileText size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3
              style={{
                fontSize: '0.92rem',
                fontWeight: '700',
                color: '#fff',
                margin: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: '450px'
              }}
              title={doc.filename}
            >
              {doc.filename || 'Document'}
            </h3>
            <span style={{ fontSize: '0.74rem', color: '#9ca3af' }}>
              Page {currentPage} of {totalPages}
            </span>
          </div>
        </div>

        {/* Center Page Nav Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={goToPrev}
            disabled={currentPage <= 1}
            style={{
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              color: currentPage <= 1 ? '#6b7280' : '#fff',
              borderRadius: '6px',
              padding: '6px 10px',
              cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.78rem'
            }}
          >
            <ChevronLeft size={16} />
            <span>Prev</span>
          </button>

          <span style={{ fontSize: '0.84rem', fontWeight: '700', color: '#fff', padding: '0 8px' }}>
            {currentPage} / {totalPages}
          </span>

          <button
            type="button"
            onClick={goToNext}
            disabled={currentPage >= totalPages}
            style={{
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              color: currentPage >= totalPages ? '#6b7280' : '#fff',
              borderRadius: '6px',
              padding: '6px 10px',
              cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.78rem'
            }}
          >
            <span>Next</span>
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Right Tools: Zoom, Open Original, Download, Close */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '6px', padding: '2px' }}>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '4px' }}
              title="Zoom Out"
            >
              <ZoomOut size={16} />
            </button>
            <span style={{ fontSize: '0.72rem', color: '#d1d5db', minWidth: '36px', textAlign: 'center' }}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.0, z + 0.2))}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: '4px' }}
              title="Zoom In"
            >
              <ZoomIn size={16} />
            </button>
          </div>

          {originalUrl && (
            <>
              <button
                type="button"
                onClick={() => window.open(originalUrl, '_blank', 'noopener,noreferrer')}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '6px 12px',
                  fontSize: '0.78rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
                title="Open in new tab"
              >
                <ExternalLink size={14} />
                <span>Open Original</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.15)',
              border: 'none',
              color: '#fff',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            title="Close (Esc)"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Center Main Stage (Current Page Preview) */}
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          position: 'relative'
        }}
      >
        {/* Previous page arrow floating */}
        {currentPage > 1 && (
          <button
            type="button"
            onClick={goToPrev}
            style={{
              position: 'fixed',
              left: '20px',
              top: '50%',
              transform: 'translateY(-50%)',
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              backgroundColor: 'rgba(30, 30, 30, 0.85)',
              border: '1px solid rgba(255,255,255,0.15)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              zIndex: 20,
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
            }}
          >
            <ChevronLeft size={24} />
          </button>
        )}

        {/* Next page arrow floating */}
        {currentPage < totalPages && (
          <button
            type="button"
            onClick={goToNext}
            style={{
              position: 'fixed',
              right: '20px',
              top: '50%',
              transform: 'translateY(-50%)',
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              backgroundColor: 'rgba(30, 30, 30, 0.85)',
              border: '1px solid rgba(255,255,255,0.15)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              zIndex: 20,
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
            }}
          >
            <ChevronRight size={24} />
          </button>
        )}

        {/* Page Render Container */}
        <div
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 0.15s ease',
            boxShadow: '0 12px 32px rgba(0,0,0,0.8)',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'hidden',
            maxWidth: '90%',
            maxHeight: '80vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {currentPreviewUrl ? (
            <img
              src={currentPreviewUrl}
              alt={`Page ${currentPage}`}
              onContextMenu={(e) => e.preventDefault()}
              style={{
                maxWidth: '100%',
                maxHeight: '80vh',
                objectFit: 'contain',
                display: 'block',
                userSelect: 'none'
              }}
            />
          ) : (
            <div
              style={{
                width: '520px',
                height: '700px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '40px',
                textAlign: 'center',
                color: '#374151'
              }}
            >
              <FileText size={64} color="#ef4444" style={{ marginBottom: '16px' }} />
              <h4 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '8px' }}>
                {doc.filename || 'Document'}
              </h4>
              <p style={{ fontSize: '0.85rem', color: '#6b7280', maxWidth: '340px', marginBottom: '20px' }}>
                Preview rendering for page {currentPage}. You can also open the original file directly.
              </p>
              {originalUrl && (
                <button
                  type="button"
                  onClick={() => window.open(originalUrl, '_blank', 'noopener,noreferrer')}
                  style={{
                    backgroundColor: '#2563eb',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontSize: '0.84rem',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Open Original Document
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Thumbnails Strip */}
      {pages.length > 1 && (
        <div
          style={{
            background: 'rgba(20, 20, 20, 0.95)',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            padding: '10px 20px',
            display: 'flex',
            justifyContent: 'center',
            gap: '10px',
            overflowX: 'auto',
            zIndex: 10
          }}
        >
          {pages.map((p, idx) => {
            const pageNum = p.pageNumber || idx + 1;
            const isSelected = pageNum === currentPage;
            const preview = p.previewUrl || p.url;

            return (
              <div
                key={pageNum}
                onClick={() => setCurrentPage(pageNum)}
                style={{
                  width: '50px',
                  height: '65px',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  border: isSelected ? '2px solid #2563eb' : '1px solid rgba(255,255,255,0.2)',
                  opacity: isSelected ? 1 : 0.65,
                  transform: isSelected ? 'scale(1.05)' : 'none',
                  transition: 'all 0.15s ease',
                  backgroundColor: '#fff',
                  flexShrink: 0,
                  position: 'relative'
                }}
              >
                {preview ? (
                  <img src={preview} alt={`Thumb ${pageNum}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', color: '#000', fontWeight: '700' }}>
                    {pageNum}
                  </div>
                )}
                <div
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    background: 'rgba(0,0,0,0.65)',
                    color: '#fff',
                    fontSize: '0.6rem',
                    textAlign: 'center',
                    padding: '1px 0'
                  }}
                >
                  {pageNum}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DocumentViewerModal;

