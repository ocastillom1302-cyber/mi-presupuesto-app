import React from 'react';
import { X, Download, FileSpreadsheet, FileText } from 'lucide-react';

export const PdfPreviewModal = ({ pdfUrl, onClose, onDownload, onDownloadExcel }) => {
  if (!pdfUrl) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '900px', width: '90%', height: '90vh', display: 'flex', flexDirection: 'column' }}>
        
        {/* Modal Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'white' }}>Vista Previa del Presupuesto</h2>
          <button onClick={onClose} className="btn-icon" style={{ color: 'var(--text-muted)', background: 'transparent', padding: '4px' }}>
            <X size={20} />
          </button>
        </div>

        {/* PDF Iframe Viewer */}
        <div style={{ flex: 1, backgroundColor: '#333', borderRadius: 'var(--radius-md)', overflow: 'hidden', marginBottom: '16px' }}>
          <iframe 
            src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=0`} 
            style={{ width: '100%', height: '100%', border: 'none' }}
            title="PDF Preview"
          />
        </div>

        {/* Modal Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ marginRight: 'auto' }}>
            Cerrar
          </button>
          
          {onDownloadExcel && (
            <button onClick={onDownloadExcel} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px', borderColor: 'var(--success)', color: 'var(--success)' }}>
              <FileSpreadsheet size={18} />
              Exportar a Excel
            </button>
          )}

          <button onClick={onDownload} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileText size={18} />
            Exportar a PDF
          </button>
        </div>

      </div>
    </div>
  );
};
