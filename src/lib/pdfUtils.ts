import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { Asset } from '../types';

export const generateInventoryPDF = (
  assets: Asset[],
  location: { bloc: string; floor: string; room: string },
  academicYear: string = "2025/2026"
) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(10);
  doc.text("République Algérienne Démocratique et Populaire", 105, 10, { align: 'center' });
  doc.text("Ministère de l'Enseignement Supérieur et de la Recherche Scientifique", 105, 15, { align: 'center' });
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("ESTIN", 105, 25, { align: 'center' });
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Ecole Supérieure en Sciences et Technologies de l'Informatique et du Numérique", 105, 30, { align: 'center' });
  
  doc.setFontSize(10);
  doc.text(`Année Universitaire : ${academicYear}`, 20, 40);
  
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("Fiche d'inventaire", 105, 55, { align: 'center' });
  
  doc.setFontSize(12);
  doc.text(location.floor, 105, 65, { align: 'center' });
  doc.text(`Salle N°: ${location.room}`, 20, 75);
  
  // Table
  const tableData = assets.map((asset, index) => [
    (index + 1).toString().padStart(2, '0'),
    asset.designation,
    asset.inventoryNumber,
    asset.quantity.toString().padStart(2, '0'),
    asset.observation || (asset.status === 'Conforme' ? 'Conforme à la décharge' : 'Non conforme')
  ]);
  
  (doc as any).autoTable({
    startY: 80,
    head: [['N°', 'Désignation', "N° d'inventaire", 'Quantité', 'Observation']],
    body: tableData,
    theme: 'grid',
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 60 },
      2: { cellWidth: 50 },
      3: { cellWidth: 20 },
      4: { cellWidth: 50 }
    }
  });
  
  // Footer
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageSize = doc.internal.pageSize;
    const pageHeight = pageSize.height ? pageSize.height : pageSize.getHeight();
    doc.setFontSize(8);
    doc.text("Ecole Supérieure en Sciences et Technologies de l'Informatique et du Numérique (ESTIN)", 105, pageHeight - 15, { align: 'center' });
    doc.text("Amizour- Bejaia  /  Téléphone : 034 82 49 09  /  Contact@estin.dz", 105, pageHeight - 10, { align: 'center' });
  }
  
  return doc;
};

export const generateLabelsPDF = (assets: Asset[]) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });
  
  const labelWidth = 60;
  const labelHeight = 40;
  const margin = 10;
  const gap = 5;
  
  let x = margin;
  let y = margin;
  
  assets.forEach((asset, index) => {
    if (index > 0 && index % 21 === 0) {
      doc.addPage();
      x = margin;
      y = margin;
    }
    
    // Label Border
    doc.setDrawColor(200);
    doc.rect(x, y, labelWidth, labelHeight);
    
    // Content
    doc.setFontSize(6);
    doc.setTextColor(150);
    doc.text("ESTIN PATRIMOINE", x + labelWidth / 2, y + 5, { align: 'center' });
    
    doc.setFontSize(8);
    doc.setTextColor(0);
    doc.setFont("helvetica", "bold");
    const designation = asset.designation.length > 25 ? asset.designation.substring(0, 22) + "..." : asset.designation;
    doc.text(designation, x + labelWidth / 2, y + 30, { align: 'center' });
    
    doc.setFontSize(7);
    doc.setTextColor(0, 100, 255);
    doc.text(asset.inventoryNumber, x + labelWidth / 2, y + 35, { align: 'center' });
    
    // QR Code Placeholder (In a real app, we'd use a canvas to draw the QR code to the PDF)
    doc.setDrawColor(230);
    doc.rect(x + labelWidth / 2 - 10, y + 8, 20, 20);
    doc.setFontSize(5);
    doc.setTextColor(200);
    doc.text("QR CODE", x + labelWidth / 2, y + 18, { align: 'center' });
    
    x += labelWidth + gap;
    if (x + labelWidth > 210 - margin) {
      x = margin;
      y += labelHeight + gap;
    }
  });
  
  return doc;
};
