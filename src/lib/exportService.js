import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

/**
 * Formats a number to currency string (es-ES layout, e.g. 1.234,56)
 */
const formatCurrency = (val) => {
  if (!val && val !== 0) return '';
  const num = parseFloat(val) || 0;
  return '$' + num.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
};

const hexToRgb = (hex) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? [
    parseInt(result[1], 16),
    parseInt(result[2], 16),
    parseInt(result[3], 16)
  ] : [99, 102, 241];
};

const getCompanySettings = () => {
  try {
    const stored = localStorage.getItem('presupuestos_companySettings');
    return stored ? JSON.parse(stored) : null;
  } catch(e) {
    return null;
  }
};

/**
 * Generates a PDF from the budget data.
 * @returns {jsPDF} The jsPDF document instance
 */
export const exportBudgetToPDF = (budget, structuredData, totals) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const settings = getCompanySettings();
  const pageWidth = doc.internal.pageSize.getWidth();

  // --- HEADER (ELEGANT DESIGN) ---
  if (settings?.logo) {
    try {
      doc.addImage(settings.logo, 'PNG', 14, 15, 30, 15, undefined, 'FAST');
    } catch(e) { }
  }

  doc.setFontSize(22);
  doc.setTextColor(140, 140, 140);
  doc.text(settings?.companyName || 'EMPRESA', pageWidth - 14, 20, { align: 'right' });
  
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  if (settings?.companyRut) doc.text(settings.companyRut, pageWidth - 14, 25, { align: 'right' });
  if (settings?.companyAddress) {
    const splitAddr = doc.splitTextToSize(settings.companyAddress, 60);
    doc.text(splitAddr, pageWidth - 14, 30, { align: 'right' });
  }

  // --- TITLE ---
  doc.setFontSize(24);
  doc.setTextColor(180, 180, 180);
  doc.text(`Presupuesto # ${budget.budget_number}`, 14, 55);

  // --- METADATA ---
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.setFont(undefined, 'bold');
  doc.text('Fecha de presupuesto:', 14, 65);
  doc.text('Proyecto:', 70, 65);
  doc.text('Cliente:', 140, 65);

  doc.setFont(undefined, 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text(new Date().toLocaleDateString('es-ES'), 14, 70);
  
  const titleText = doc.splitTextToSize(budget.title, 60);
  doc.text(titleText, 70, 70);
  
  const clientText = doc.splitTextToSize(budget.client || '', 60);
  doc.text(clientText, 140, 70);

  // --- TABLE CONTENT ---
  const tableRows = [];
  
  const processNodePDF = (node) => {
    if (node.row_type === 'title') {
      const calcTotal = (n) => {
         let sum = 0;
         if (n.items) sum += n.items.reduce((s, it) => s + (parseFloat(it.quantity) || 0) * (parseFloat(it.unit_price) || 0), 0);
         if (n.children) sum += n.children.reduce((s, child) => s + calcTotal(child), 0);
         return sum;
      };
      const chapterTotal = calcTotal(node);
      const indent = "  ".repeat(node.level || 0);
      
      tableRows.push([
        { content: node.code || '', styles: { fontStyle: 'bold', textColor: [50,50,50] } },
        { content: indent + (node.description || ''), styles: { fontStyle: 'bold', textColor: [50,50,50] } },
        { content: '', styles: {} },
        { content: '', styles: {} },
        { content: '', styles: {} },
        { content: formatCurrency(chapterTotal), styles: { fontStyle: 'bold', textColor: [50,50,50], halign: 'right' } },
      ]);
      
      if (node.items) node.items.forEach(item => processNodePDF(item));
      if (node.children) node.children.forEach(child => processNodePDF(child));
    } else {
      const q = parseFloat(node.quantity) || 0;
      const up = parseFloat(node.unit_price) || 0;
      tableRows.push([
        node.code || '',
        node.description || '',
        node.unit || '',
        node.quantity || '',
        formatCurrency(up),
        formatCurrency(q * up)
      ]);
    }
  };
  
  structuredData.forEach(node => processNodePDF(node));

  // Render Table
  autoTable(doc, {
    startY: 85,
    head: [['CÓDIGO', 'DESCRIPCIÓN', 'UNIDAD', 'CANTIDAD', 'PRECIO UNITARIO', 'IMPORTE']],
    body: tableRows,
    theme: 'plain',
    headStyles: {
      textColor: [50, 50, 50],
      fontStyle: 'bold',
      lineWidth: { top: 0.2, bottom: 0.2 },
      lineColor: [100, 100, 100]
    },
    columnStyles: {
      0: { cellWidth: 16 },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 20, halign: 'right' },
      4: { cellWidth: 32, halign: 'right' },
      5: { cellWidth: 24, halign: 'right' }
    },
    styles: {
      fontSize: 9,
      cellPadding: 1.5,
      textColor: [80, 80, 80]
    },
    willDrawCell: (data) => {
      // Draw bottom border for every row
      if (data.row.section === 'body') {
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(0.1);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    }
  });

  // --- FOOTER TOTALS ---
  const finalY = doc.lastAutoTable.finalY || 85;
  const pageHeight = doc.internal.pageSize.getHeight();
  
  if (finalY + 45 > pageHeight) {
    doc.addPage();
  }
  
  const footerY = doc.lastAutoTable.finalY + 5;
  const boxX = 110;
  const valX = pageWidth - 14;
  
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.3);
  doc.rect(boxX, footerY, valX - boxX, 35, 'S');

  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text("Base imponible", boxX + 3, footerY + 6);
  doc.text(formatCurrency(totals.totalAmount), valX - 3, footerY + 6, { align: 'right' });
  
  doc.line(boxX, footerY + 9, valX, footerY + 9);

  let curY = footerY + 15;
  if (totals.generalExpensesPercentage > 0) {
    doc.text(`Gastos Generales (${totals.generalExpensesPercentage}%)`, boxX + 3, curY);
    doc.text(formatCurrency(totals.generalExpensesValue), valX - 3, curY, { align: 'right' });
    curY += 7;
  }
  if (totals.utilityPercentage > 0) {
    doc.text(`Utilidades (${totals.utilityPercentage}%)`, boxX + 3, curY);
    doc.text(formatCurrency(totals.utilitiesValue), valX - 3, curY, { align: 'right' });
    curY += 7;
  }
  if (totals.taxPercentage > 0) {
    doc.text(`IVA (${totals.taxPercentage}%)`, boxX + 3, curY);
    doc.text(formatCurrency(totals.taxValue), valX - 3, curY, { align: 'right' });
    curY += 7;
  }

  // Draw Grand Total Box
  doc.setFillColor(180, 180, 180);
  doc.rect(boxX, curY - 3, valX - boxX, 8, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFont(undefined, 'bold');
  doc.text("Total", boxX + 3, curY + 3);
  doc.text(formatCurrency(totals.grandTotal), valX - 3, curY + 3, { align: 'right' });

  // RETURN the document
  return doc;
};


/**
 * Generates an Excel (.xlsx) file from the budget data with real formulas and styling.
 */
export const exportBudgetToExcel = async (budget, structuredData, totals) => {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Presupuesto", {
    views: [{ showGridLines: false }]
  });
  
  const settings = getCompanySettings();
  
  ws.columns = [
    { header: "", key: 'code', width: 15 },
    { header: "", key: 'description', width: 50 },
    { header: "", key: 'unit', width: 10 },
    { header: "", key: 'quantity', width: 12 },
    { header: "", key: 'price', width: 15 },
    { header: "", key: 'total', width: 20 },
  ];

  // --- HEADER (ELEGANT) ---
  ws.mergeCells('B2:F2');
  ws.getCell('B2').value = settings?.companyName || 'EMPRESA';
  ws.getCell('B2').font = { size: 16, color: { argb: 'FF8C8C8C' } };
  ws.getCell('B2').alignment = { horizontal: 'right' };

  ws.mergeCells('B3:F3');
  ws.getCell('B3').value = settings?.companyRut || '';
  ws.getCell('B3').font = { size: 10, color: { argb: 'FF646464' } };
  ws.getCell('B3').alignment = { horizontal: 'right' };

  ws.mergeCells('B4:F4');
  ws.getCell('B4').value = settings?.companyAddress || '';
  ws.getCell('B4').font = { size: 10, color: { argb: 'FF646464' } };
  ws.getCell('B4').alignment = { horizontal: 'right' };

  // --- TITLE ---
  ws.mergeCells('A6:F6');
  ws.getCell('A6').value = `Presupuesto # ${budget.budget_number}`;
  ws.getCell('A6').font = { size: 18, color: { argb: 'FFB4B4B4' } };

  // Metadata
  ws.getCell('A8').value = "Fecha de presupuesto:";
  ws.getCell('B8').value = "Proyecto:";
  ws.getCell('E8').value = "Cliente:";
  
  ws.getCell('A8').font = { bold: true };
  ws.getCell('B8').font = { bold: true };
  ws.getCell('E8').font = { bold: true };
  
  ws.getCell('A9').value = new Date().toLocaleDateString('es-ES');
  ws.getCell('B9').value = budget.title || '';
  ws.getCell('E9').value = budget.client || '';
  
  ws.getCell('A9').font = { color: { argb: 'FF646464' } };
  ws.getCell('B9').font = { color: { argb: 'FF646464' } };
  ws.getCell('E9').font = { color: { argb: 'FF646464' } };

  // --- TABLE HEADERS ---
  const headerRow = ws.getRow(12);
  headerRow.values = ["CÓDIGO", "DESCRIPCIÓN", "UNIDAD", "CANTIDAD", "PRECIO UNITARIO", "IMPORTE"];
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF323232' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF646464' } },
      bottom: { style: 'thin', color: { argb: 'FF646464' } }
    };
  });
  
  let currentRowIndex = 13;
  const itemRowIndexes = [];
  const currencyFormat = '"$" #,##0';

  const processNodeExcel = (node) => {
    if (node.row_type === 'title') {
      const chapterRow = ws.getRow(currentRowIndex);
      const indent = "   ".repeat(node.level || 0);
      chapterRow.values = [node.code || '', indent + (node.description || ''), '', '', '', ''];
      chapterRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FF323232' } };
      });
      currentRowIndex++;
      
      if (node.items) node.items.forEach(item => processNodeExcel(item));
      if (node.children) node.children.forEach(child => processNodeExcel(child));
    } else {
      const itemRow = ws.getRow(currentRowIndex);
      itemRow.values = [
        node.code || '',
        node.description || '',
        node.unit || '',
        node.quantity || 0,
        node.unit_price || 0,
        { formula: `D${currentRowIndex}*E${currentRowIndex}`, result: (node.quantity || 0) * (node.unit_price || 0) }
      ];
      itemRow.getCell(5).numFmt = currencyFormat;
      itemRow.getCell(6).numFmt = currencyFormat;
      itemRow.eachCell(c => c.border = { bottom: { style: 'hair', color: { argb: 'FFC8C8C8' } } });
      
      itemRowIndexes.push(currentRowIndex);
      currentRowIndex++;
    }
  };
  
  structuredData.forEach(node => processNodeExcel(node));

  currentRowIndex += 2;

  // --- FOOTER TOTALS ---
  const applyTotalStyle = (row, isGrandTotal = false) => {
    row.getCell(5).font = { bold: isGrandTotal, color: { argb: 'FF646464' } };
    row.getCell(5).alignment = { horizontal: 'left' };
    row.getCell(6).font = { bold: isGrandTotal };
    row.getCell(6).numFmt = currencyFormat;
  };

  let subtotalFormula = "0";
  if (itemRowIndexes.length > 0) {
    subtotalFormula = itemRowIndexes.map(r => `F${r}`).join('+');
  }
  const subtotalRowIdx = currentRowIndex;
  const subtotalRow = ws.getRow(subtotalRowIdx);
  subtotalRow.getCell(5).value = "Base imponible";
  subtotalRow.getCell(6).value = { formula: subtotalFormula };
  applyTotalStyle(subtotalRow);
  
  // Top border for totals block
  subtotalRow.getCell(5).border = { top: { style: 'thin', color: { argb: 'FFB4B4B4' } } };
  subtotalRow.getCell(6).border = { top: { style: 'thin', color: { argb: 'FFB4B4B4' } } };
  
  currentRowIndex++;

  const ggRowIdx = currentRowIndex;
  const ggRow = ws.getRow(ggRowIdx);
  ggRow.getCell(5).value = `Gastos Generales (${totals.generalExpensesPercentage}%)`;
  ggRow.getCell(6).value = { formula: `F${subtotalRowIdx}*${totals.generalExpensesPercentage / 100}` };
  applyTotalStyle(ggRow);
  currentRowIndex++;

  const utilRowIdx = currentRowIndex;
  const utilRow = ws.getRow(utilRowIdx);
  utilRow.getCell(5).value = `Utilidades (${totals.utilityPercentage}%)`;
  utilRow.getCell(6).value = { formula: `F${subtotalRowIdx}*${totals.utilityPercentage / 100}` };
  applyTotalStyle(utilRow);
  currentRowIndex++;

  const taxRowIdx = currentRowIndex;
  const taxRow = ws.getRow(taxRowIdx);
  taxRow.getCell(5).value = `IVA (${totals.taxPercentage}%)`;
  taxRow.getCell(6).value = { formula: `(F${subtotalRowIdx}+F${ggRowIdx}+F${utilRowIdx})*${totals.taxPercentage / 100}` };
  applyTotalStyle(taxRow);
  currentRowIndex++;

  // Total Box
  const totalRowIdx = currentRowIndex;
  const totalRow = ws.getRow(totalRowIdx);
  totalRow.getCell(5).value = "TOTAL";
  totalRow.getCell(6).value = { formula: `F${subtotalRowIdx}+F${ggRowIdx}+F${utilRowIdx}+F${taxRowIdx}` };
  
  totalRow.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB4B4B4' } };
  totalRow.getCell(5).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  totalRow.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB4B4B4' } };
  totalRow.getCell(6).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  totalRow.getCell(6).numFmt = currencyFormat;

  const buffer = await workbook.xlsx.writeBuffer();
  const safeClientName = (budget.client || 'General').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const filename = `Presupuesto_${budget.budget_number}_${safeClientName}.xlsx`;
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, filename);
};

/**
 * Generates an Excel (.xlsx) file from the Resource Takeoff (Explosión de Insumos) data.
 */
export const exportTakeoffToExcel = async (takeoffData, budget) => {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Explosión de Insumos", {
    views: [{ showGridLines: false }]
  });

  const settings = getCompanySettings();
  
  ws.columns = [
    { header: "", key: 'description', width: 60 },
    { header: "", key: 'unit', width: 15 },
    { header: "", key: 'quantity', width: 20 },
    { header: "", key: 'price', width: 20 },
    { header: "", key: 'total', width: 25 },
  ];

  // --- HEADER (ELEGANT) ---
  ws.mergeCells('B2:E2');
  ws.getCell('B2').value = settings?.companyName || 'EMPRESA';
  ws.getCell('B2').font = { size: 16, color: { argb: 'FF8C8C8C' } };
  ws.getCell('B2').alignment = { horizontal: 'right' };

  ws.mergeCells('B3:E3');
  ws.getCell('B3').value = settings?.companyRut || '';
  ws.getCell('B3').font = { size: 10, color: { argb: 'FF646464' } };
  ws.getCell('B3').alignment = { horizontal: 'right' };

  ws.mergeCells('B4:E4');
  ws.getCell('B4').value = settings?.companyAddress || '';
  ws.getCell('B4').font = { size: 10, color: { argb: 'FF646464' } };
  ws.getCell('B4').alignment = { horizontal: 'right' };

  // --- TITLE ---
  ws.mergeCells('A6:E6');
  ws.getCell('A6').value = `Explosión de Insumos`;
  ws.getCell('A6').font = { size: 18, color: { argb: 'FFB4B4B4' } };

  // Metadata
  ws.getCell('A8').value = "Proyecto:";
  ws.getCell('C8').value = "Cliente:";
  ws.getCell('E8').value = "Presupuesto N°:";
  
  ws.getCell('A8').font = { bold: true };
  ws.getCell('C8').font = { bold: true };
  ws.getCell('E8').font = { bold: true };
  
  ws.getCell('A9').value = budget.name || budget.title || '';
  ws.getCell('C9').value = budget.client || 'Sin Cliente';
  ws.getCell('E9').value = budget.budget_number || '-';
  
  ws.getCell('A9').font = { color: { argb: 'FF646464' } };
  ws.getCell('C9').font = { color: { argb: 'FF646464' } };
  ws.getCell('E9').font = { color: { argb: 'FF646464' } };

  let currentRowIdx = 12;
  let grandTotal = 0;
  
  const headerStyle = {
    font: { bold: true, color: { argb: 'FF323232' } },
    alignment: { vertical: 'middle', horizontal: 'center' },
    border: {
      top: { style: 'thin', color: { argb: 'FF646464' } },
      bottom: { style: 'thin', color: { argb: 'FF646464' } }
    }
  };

  const rowStyle = {
    border: { bottom: { style: 'hair', color: { argb: 'FFC8C8C8' } } }
  };
  
  const categoryTitleStyle = {
    font: { size: 12, bold: true, color: { argb: 'FF323232' } },
    alignment: { vertical: 'middle', horizontal: 'left' }
  };

  // Render by category
  Object.entries(takeoffData).forEach(([category, items]) => {
    if (items.length === 0) return;

    const categoryTotal = items.reduce((acc, curr) => acc + curr.total, 0);
    grandTotal += categoryTotal;

    // Category Header
    ws.mergeCells(`A${currentRowIdx}:D${currentRowIdx}`);
    const catCell = ws.getCell(`A${currentRowIdx}`);
    catCell.value = category.toUpperCase();
    catCell.style = categoryTitleStyle;
    
    const catTotalCell = ws.getCell(`E${currentRowIdx}`);
    catTotalCell.value = categoryTotal;
    catTotalCell.style = { ...categoryTitleStyle, alignment: { horizontal: 'right' }, numFmt: '"$"#,##0' };
    
    currentRowIdx++;

    // Table Headers
    const headers = ws.addRow(['DESCRIPCIÓN', 'UNIDAD', 'CANTIDAD TOTAL', 'PRECIO UNIT.', 'COSTO TOTAL']);
    headers.eachCell((cell) => { cell.style = headerStyle; });
    
    currentRowIdx++;

    // Items
    items.forEach(item => {
      const row = ws.addRow([
        item.description,
        item.unit,
        item.quantity,
        item.unit_price,
        item.total
      ]);

      row.getCell(1).style = rowStyle;
      row.getCell(2).style = { ...rowStyle, alignment: { horizontal: 'center' } };
      row.getCell(3).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '#,##0.00' };
      row.getCell(4).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '"$"#,##0' };
      row.getCell(5).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '"$"#,##0' };
      
      currentRowIdx++;
    });

    ws.addRow([]);
    currentRowIdx++;
  });

  // Grand Total
  ws.mergeCells(`A${currentRowIdx}:D${currentRowIdx}`);
  const grandTotalTextCell = ws.getCell(`A${currentRowIdx}`);
  grandTotalTextCell.value = "COSTO DIRECTO TOTAL";
  grandTotalTextCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  grandTotalTextCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB4B4B4' } };
  grandTotalTextCell.alignment = { horizontal: 'right', vertical: 'middle' };

  const grandTotalCell = ws.getCell(`E${currentRowIdx}`);
  grandTotalCell.value = grandTotal;
  grandTotalCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  grandTotalCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB4B4B4' } };
  grandTotalCell.alignment = { horizontal: 'right', vertical: 'middle' };
  grandTotalCell.numFmt = '"$"#,##0';

  const buffer = await workbook.xlsx.writeBuffer();
  const safeClientName = (budget.client || 'General').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const filename = `Explosion_Insumos_${budget.budget_number}_${safeClientName}.xlsx`;
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, filename);
};

/**
 * Generates an Excel (.xlsx) file for the Progress Tracker (Estado de Pago).
 */
export const exportProgressToExcel = async (budget, rows) => {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Estado de Pago", {
    views: [{ showGridLines: false }]
  });
  
  const settings = getCompanySettings();

  ws.columns = [
    { header: "", key: 'code', width: 12 },
    { header: "", key: 'description', width: 50 },
    { header: "", key: 'unit', width: 10 },
    { header: "", key: 'total_qty', width: 12 },
    { header: "", key: 'prev_qty', width: 12 },
    { header: "", key: 'missing_qty', width: 12 },
    { header: "", key: 'price', width: 15 },
    { header: "", key: 'progress_qty', width: 15 },
    { header: "", key: 'progress_perc', width: 12 },
    { header: "", key: 'amount', width: 15 },
  ];

  // --- HEADER (ELEGANT) ---
  ws.mergeCells('F2:J2');
  ws.getCell('F2').value = settings?.companyName || 'EMPRESA';
  ws.getCell('F2').font = { size: 16, color: { argb: 'FF8C8C8C' } };
  ws.getCell('F2').alignment = { horizontal: 'right' };

  ws.mergeCells('F3:J3');
  ws.getCell('F3').value = settings?.companyRut || '';
  ws.getCell('F3').font = { size: 10, color: { argb: 'FF646464' } };
  ws.getCell('F3').alignment = { horizontal: 'right' };

  ws.mergeCells('F4:J4');
  ws.getCell('F4').value = settings?.companyAddress || '';
  ws.getCell('F4').font = { size: 10, color: { argb: 'FF646464' } };
  ws.getCell('F4').alignment = { horizontal: 'right' };

  // --- TITLE ---
  ws.mergeCells('A6:J6');
  ws.getCell('A6').value = `ESTADO DE PAGO`;
  ws.getCell('A6').font = { size: 18, color: { argb: 'FFB4B4B4' } };

  // Metadata
  ws.getCell('A8').value = "Fecha:";
  ws.getCell('C8').value = "Proyecto:";
  ws.getCell('G8').value = "Cliente:";
  ws.getCell('I8').value = "Presupuesto N°:";
  
  ws.getCell('A8').font = { bold: true };
  ws.getCell('C8').font = { bold: true };
  ws.getCell('G8').font = { bold: true };
  ws.getCell('I8').font = { bold: true };
  
  ws.getCell('A9').value = new Date().toLocaleDateString();
  ws.getCell('C9').value = budget.name || budget.title || '';
  ws.getCell('G9').value = budget.client || 'Sin Cliente';
  ws.getCell('I9').value = budget.budget_number || '-';
  
  ws.getCell('A9').font = { color: { argb: 'FF646464' } };
  ws.getCell('C9').font = { color: { argb: 'FF646464' } };
  ws.getCell('G9').font = { color: { argb: 'FF646464' } };
  ws.getCell('I9').font = { color: { argb: 'FF646464' } };

  // --- STYLES ---
  const headerStyle = {
    font: { bold: true, color: { argb: 'FF323232' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
    border: {
      top: { style: 'thin', color: { argb: 'FF646464' } },
      bottom: { style: 'thin', color: { argb: 'FF646464' } }
    }
  };

  const rowStyle = {
    border: { bottom: { style: 'hair', color: { argb: 'FFC8C8C8' } } }
  };

  // Table Headers
  const headers = ws.getRow(12);
  headers.values = ['ÍTEM', 'DESCRIPCIÓN', 'UNIDAD', 'CANT. TOTAL', 'PAGADO ANT.', 'FALTANTE', 'PRECIO UNIT.', 'AVANCE (CANT.)', '% AVANCE', 'A COBRAR'];
  headers.eachCell((cell) => {
    cell.style = headerStyle;
  });

  let totalMonto = 0;
  let currentRowIdx = 13;

  // Items
  rows.forEach(row => {
    const progQty = parseFloat(row.progress_qty) || 0;
    const prevQty = parseFloat(row.prev_progress_qty) || 0;
    const totalQty = parseFloat(row.quantity) || 0;
    const missingQty = Math.max(0, totalQty - prevQty);
    const perc = totalQty > 0 ? (progQty / totalQty) : 0;
    const price = parseFloat(row.unit_price) || 0;
    const aCobrar = progQty * price;

    totalMonto += aCobrar;

    const dataRow = ws.getRow(currentRowIdx);
    dataRow.values = [
      row.code,
      row.description,
      row.unit,
      totalQty,
      prevQty,
      missingQty,
      price,
      progQty,
      perc,
      aCobrar
    ];

    dataRow.getCell(1).style = { ...rowStyle, alignment: { horizontal: 'center' } };
    dataRow.getCell(2).style = rowStyle;
    dataRow.getCell(3).style = { ...rowStyle, alignment: { horizontal: 'center' } };
    dataRow.getCell(4).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '#,##0.00' };
    dataRow.getCell(5).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '#,##0.00' };
    dataRow.getCell(6).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '#,##0.00' };
    dataRow.getCell(7).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '"$"#,##0' };
    dataRow.getCell(8).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '#,##0.00' };
    dataRow.getCell(9).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '0.0%' };
    dataRow.getCell(10).style = { ...rowStyle, alignment: { horizontal: 'right' }, numFmt: '"$"#,##0' };
    
    currentRowIdx++;
  });

  ws.addRow([]);
  currentRowIdx++;

  // Grand Total
  ws.mergeCells(`A${currentRowIdx}:I${currentRowIdx}`);
  const grandTotalTextCell = ws.getCell(`A${currentRowIdx}`);
  grandTotalTextCell.value = "TOTAL A COBRAR (ESTADO DE PAGO)";
  grandTotalTextCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  grandTotalTextCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB4B4B4' } };
  grandTotalTextCell.alignment = { horizontal: 'right', vertical: 'middle' };

  const grandTotalCell = ws.getCell(`J${currentRowIdx}`);
  grandTotalCell.value = totalMonto;
  grandTotalCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  grandTotalCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB4B4B4' } };
  grandTotalCell.alignment = { horizontal: 'right', vertical: 'middle' };
  grandTotalCell.numFmt = '"$"#,##0';

  const buffer = await workbook.xlsx.writeBuffer();
  const safeClientName = (budget.client || 'General').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const filename = `Estado_Pago_${budget.budget_number}_${safeClientName}.xlsx`;
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, filename);
};

/**
 * Generates a PDF file for a specific past Progress Report (Estado de Pago).
 */
export const exportReportToPdf = (budget, report, rows) => {
  const settings = getCompanySettings();

  const doc = new jsPDF('portrait', 'pt', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();

  // --- HEADER (ELEGANT DESIGN) ---
  if (settings?.logo) {
    try {
      doc.addImage(settings.logo, 'PNG', 40, 40, 85, 42, undefined, 'FAST');
    } catch(e) { }
  }

  doc.setFontSize(22);
  doc.setTextColor(140, 140, 140);
  doc.text(settings?.companyName || 'EMPRESA', pageWidth - 40, 55, { align: 'right' });
  
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  if (settings?.companyRut) doc.text(settings.companyRut, pageWidth - 40, 70, { align: 'right' });
  if (settings?.companyAddress) {
    const splitAddr = doc.splitTextToSize(settings.companyAddress, 170);
    doc.text(splitAddr, pageWidth - 40, 85, { align: 'right' });
  }

  // --- TITLE ---
  doc.setFontSize(24);
  doc.setTextColor(180, 180, 180);
  doc.text(`Estado de Pago #${report.edp_number}`, 40, 150);
  if (report.title) {
    doc.setFontSize(14);
    doc.text(report.title, 40, 170);
  }

  // --- METADATA ---
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.setFont(undefined, 'bold');
  doc.text('Fecha:', 40, 200);
  doc.text('Proyecto:', 180, 200);
  doc.text('Cliente:', 380, 200);

  doc.setFont(undefined, 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text(new Date(report.created_at).toLocaleDateString(), 40, 215);
  
  const titleText = doc.splitTextToSize(budget.name || budget.title || 'Sin Título', 180);
  doc.text(titleText, 180, 215);
  
  const clientText = doc.splitTextToSize(budget.client || 'Sin Cliente', 180);
  doc.text(clientText, 380, 215);

  // --- TABLE CONTENT ---
  const tableData = [];
  let totalCalculated = 0;

  if (report.details && Array.isArray(report.details)) {
    report.details.forEach(detail => {
      const row = rows.find(r => r.id === detail.id);
      if (row) {
        const price = parseFloat(row.unit_price) || 0;
        const total = price * detail.qty;
        totalCalculated += total;
        
        tableData.push([
          row.code,
          row.description,
          row.unit,
          formatCurrency(price),
          detail.qty.toLocaleString('es-CL'),
          formatCurrency(total)
        ]);
      }
    });
  }

  autoTable(doc, {
    startY: 250,
    head: [['ÍTEM', 'DESCRIPCIÓN', 'UNIDAD', 'PRECIO UNIT.', 'CANT. AVANCE', 'IMPORTE']],
    body: tableData,
    theme: 'plain',
    headStyles: {
      textColor: [50, 50, 50],
      fontStyle: 'bold',
      lineWidth: { top: 0.5, bottom: 0.5 },
      lineColor: [100, 100, 100]
    },
    styles: {
      fontSize: 9,
      cellPadding: 8,
      textColor: [80, 80, 80]
    },
    columnStyles: {
      0: { cellWidth: 50 },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 40, halign: 'center' },
      3: { cellWidth: 70, halign: 'right' },
      4: { cellWidth: 70, halign: 'right' },
      5: { cellWidth: 70, halign: 'right' }
    },
    willDrawCell: (data) => {
      if (data.row.section === 'body') {
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(0.5);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    }
  });

  // --- FOOTER TOTALS ---
  const finalY = doc.lastAutoTable.finalY || 250;
  const pageHeight = doc.internal.pageSize.getHeight();
  
  if (finalY + 120 > pageHeight) {
    doc.addPage();
  }
  
  const footerY = doc.lastAutoTable.finalY + 15;
  const boxX = 300;
  const valX = pageWidth - 40;
  
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(1);
  doc.rect(boxX, footerY, valX - boxX, 50, 'S');

  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text("Base imponible", boxX + 8, footerY + 18);
  doc.text(formatCurrency(totalCalculated), valX - 8, footerY + 18, { align: 'right' });
  
  doc.line(boxX, footerY + 25, valX, footerY + 25);

  // Draw Grand Total Box
  doc.setFillColor(180, 180, 180);
  doc.rect(boxX, footerY + 25, valX - boxX, 25, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFont(undefined, 'bold');
  doc.text("TOTAL", boxX + 8, footerY + 42);
  doc.text(formatCurrency(totalCalculated), valX - 8, footerY + 42, { align: 'right' });

  const safeClientName = (budget.client || 'General').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  doc.save(`Estado_Pago_${report.edp_number}_${safeClientName}.pdf`);
};


export const exportReportToExcel = async (budget, report, rows) => {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet(`EDP #${report.edp_number}`, {
    views: [{ showGridLines: false }]
  });
  
  const settings = getCompanySettings();
  
  ws.columns = [
    { header: "", key: 'code', width: 15 },
    { header: "", key: 'description', width: 50 },
    { header: "", key: 'unit', width: 10 },
    { header: "", key: 'price', width: 15 },
    { header: "", key: 'qty', width: 15 },
    { header: "", key: 'total', width: 20 },
  ];

  // --- HEADER ---
  ws.mergeCells('B2:F2');
  ws.getCell('B2').value = settings?.companyName || 'EMPRESA';
  ws.getCell('B2').font = { size: 16, color: { argb: 'FF8C8C8C' } };
  ws.getCell('B2').alignment = { horizontal: 'right' };

  ws.mergeCells('B3:F3');
  ws.getCell('B3').value = settings?.companyRut || '';
  ws.getCell('B3').font = { size: 10, color: { argb: 'FF646464' } };
  ws.getCell('B3').alignment = { horizontal: 'right' };

  // --- TITLE ---
  ws.mergeCells('A5:F5');
  ws.getCell('A5').value = `Estado de Pago # ${report.edp_number}`;
  ws.getCell('A5').font = { size: 18, color: { argb: 'FFB4B4B4' } };

  if (report.title) {
    ws.mergeCells('A6:F6');
    ws.getCell('A6').value = report.title;
    ws.getCell('A6').font = { size: 14, color: { argb: 'FF323232' } };
  }

  // Metadata
  ws.getCell('A8').value = "Fecha:";
  ws.getCell('B8').value = "Proyecto:";
  ws.getCell('E8').value = "Cliente:";
  
  ws.getCell('A8').font = { bold: true };
  ws.getCell('B8').font = { bold: true };
  ws.getCell('E8').font = { bold: true };
  
  ws.getCell('A9').value = new Date(report.created_at).toLocaleDateString('es-ES');
  ws.getCell('B9').value = budget.title || '';
  ws.getCell('E9').value = budget.client || '';
  
  // --- TABLE HEADERS ---
  const headerRow = ws.getRow(12);
  headerRow.values = ["CÓDIGO", "DESCRIPCIÓN", "UNIDAD", "PRECIO UNIT.", "CANT. AVANCE", "IMPORTE"];
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF323232' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF646464' } },
      bottom: { style: 'thin', color: { argb: 'FF646464' } }
    };
  });
  
  let currentRowIndex = 13;
  const currencyFormat = '"$" #,##0';
  let totalCalculated = 0;

  if (report.details && Array.isArray(report.details)) {
    report.details.forEach(detail => {
      const row = rows.find(r => r.id === detail.id);
      if (row) {
        const price = parseFloat(row.unit_price) || 0;
        const total = price * detail.qty;
        totalCalculated += total;
        
        const itemRow = ws.getRow(currentRowIndex);
        itemRow.values = [
          row.code || '',
          row.description || '',
          row.unit || '',
          price,
          detail.qty,
          total
        ];
        itemRow.getCell(4).numFmt = currencyFormat;
        itemRow.getCell(6).numFmt = currencyFormat;
        itemRow.eachCell(c => c.border = { bottom: { style: 'hair', color: { argb: 'FFC8C8C8' } } });
        
        currentRowIndex++;
      }
    });
  }

  currentRowIndex += 2;

  // --- FOOTER TOTALS ---
  const totalRow = ws.getRow(currentRowIndex);
  totalRow.getCell(5).value = "TOTAL";
  totalRow.getCell(5).font = { bold: true };
  totalRow.getCell(5).alignment = { horizontal: 'right' };
  
  totalRow.getCell(6).value = totalCalculated;
  totalRow.getCell(6).font = { bold: true };
  totalRow.getCell(6).numFmt = currencyFormat;
  totalRow.getCell(6).border = { top: { style: 'double', color: { argb: 'FF323232' } } };

  // Generate blob
  const buffer = await workbook.xlsx.writeBuffer();
  const safeClientName = (budget.client || 'General').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  saveAs(new Blob([buffer]), `Estado_Pago_${report.edp_number}_${safeClientName}.xlsx`);
};
