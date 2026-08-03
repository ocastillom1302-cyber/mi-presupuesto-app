import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';

export const downloadImportTemplate = async () => {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('Plantilla Importacion');
  
  ws.columns = [
    { header: "CÓDIGO", key: 'code', width: 15 },
    { header: "DESCRIPCIÓN", key: 'description', width: 50 },
    { header: "UNIDAD", key: 'unit', width: 10 },
    { header: "CANTIDAD", key: 'quantity', width: 15 },
    { header: "PRECIO UNIT.", key: 'price', width: 15 }
  ];

  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B82F6' } };
  });

  ws.addRow({ code: "1", description: "Obras Preliminares" });
  ws.addRow({ code: "1.1", description: "Instalación de Faenas" });
  ws.addRow({ code: "1.1.1", description: "Cierre perimetral", unit: "ML", quantity: 50, price: 15000 });
  
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Plantilla_Presupuesto.xlsx";
  a.click();
  URL.revokeObjectURL(url);
};

export const parseExcelImport = async (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        if (rawRows.length < 2) {
          throw new Error("El archivo no tiene suficientes filas.");
        }
        
        const headers = rawRows[0].map(h => typeof h === 'string' ? h.trim().toUpperCase() : '');
        
        const colMap = {
          code: headers.findIndex(h => h === 'CÓDIGO' || h === 'CODIGO'),
          desc: headers.findIndex(h => h === 'DESCRIPCIÓN' || h === 'DESCRIPCION'),
          unit: headers.findIndex(h => h === 'UNIDAD'),
          qty: headers.findIndex(h => h === 'CANTIDAD'),
          price: headers.findIndex(h => h === 'PRECIO UNIT.' || h === 'PRECIO UNITARIO' || h === 'PRECIO')
        };
        
        if (colMap.desc === -1) {
          throw new Error("No se encontró la columna 'DESCRIPCIÓN' en la cabecera.");
        }
        
        const parsedData = [];
        
        for (let i = 1; i < rawRows.length; i++) {
          const row = rawRows[i];
          if (!row || row.length === 0) continue;
          
          const code = colMap.code !== -1 ? row[colMap.code] : null;
          const desc = row[colMap.desc];
          
          if (!desc) continue;
          
          const unit = colMap.unit !== -1 ? row[colMap.unit] : null;
          const rawQty = colMap.qty !== -1 ? row[colMap.qty] : null;
          const rawPrice = colMap.price !== -1 ? row[colMap.price] : null;
          
          const qty = parseFloat(rawQty) || 0;
          const price = parseFloat(rawPrice) || 0;
          
          const isChapter = (!unit || unit.toString().trim() === '') && price === 0 && qty === 0;
          
          let level = 0;
          if (isChapter && code) {
            const parts = code.toString().split('.');
            level = Math.max(0, parts.length - 1);
          }
          
          parsedData.push({
            code: code ? code.toString() : '',
            description: desc.toString(),
            row_type: isChapter ? 'title' : 'item',
            unit: isChapter ? null : (unit ? unit.toString() : 'UN'),
            quantity: isChapter ? 0 : qty,
            unit_price: isChapter ? 0 : price,
            level: isChapter ? level : 0
          });
        }
        
        resolve(parsedData);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};
