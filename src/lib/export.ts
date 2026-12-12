import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { fmt, fmtDate, fmtDateTime } from "./format";

// ---------- أدوات عامة: HTML إلى PDF ----------

type PdfOptions = {
  orientation?: "portrait" | "landscape";
  marginMm?: number;
};

async function htmlToPdf(element: HTMLElement, filename: string, opts: PdfOptions = {}) {
  const orientation = opts.orientation ?? "portrait";
  const margin = opts.marginMm ?? 8;
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: "#ffffff",
    logging: false,
    useCORS: true,
  });
  const pdfW = orientation === "portrait" ? 210 : 297;
  const pdfH = orientation === "portrait" ? 297 : 210;
  const pxPerMm = canvas.width / pdfW; // العنصر بعرض الصفحة تقريباً
  const pageHeightPx = Math.floor((pdfH - margin * 2) * pxPerMm);
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4" });
  const pageWidthPx = canvas.width;

  let rendered = 0;
  let page = 0;
  while (rendered < canvas.height) {
    const sliceH = Math.min(pageHeightPx, canvas.height - rendered);
    const slice = document.createElement("canvas");
    slice.width = pageWidthPx;
    slice.height = sliceH;
    const sctx = slice.getContext("2d")!;
    sctx.fillStyle = "#ffffff";
    sctx.fillRect(0, 0, slice.width, slice.height);
    sctx.drawImage(canvas, 0, rendered, pageWidthPx, sliceH, 0, 0, pageWidthPx, sliceH);
    if (page > 0) doc.addPage();
    const imgData = slice.toDataURL("image/jpeg", 0.92);
    doc.addImage(imgData, "JPEG", margin, margin, pdfW - margin * 2, sliceH / pxPerMm);
    rendered += sliceH;
    page++;
  }
  doc.save(filename);
}

let host: HTMLElement | null = null;
function printHost(): HTMLElement {
  if (!host || !document.body.contains(host)) {
    host = document.createElement("div");
    host.id = "pdf-print-host";
    host.setAttribute("dir", "rtl");
    host.style.cssText =
      "position:fixed;top:0;left:-12000px;z-index:-1;background:#fff;color:#1c1917;font-family:Cairo,sans-serif;";
    document.body.appendChild(host);
  }
  host.innerHTML = "";
  return host;
}

const cell = (t: string | number, extra = "") =>
  `<td style="border:1px solid #e7e5e4;padding:6px 8px;font-size:12px;${extra}">${t}</td>`;

function shopHeader(shopName: string, subtitle: string): string {
  return `
    <div style="text-align:center;border-bottom:2.5px solid #f59e0b;padding-bottom:10px;margin-bottom:14px;">
      <div style="font-size:20px;font-weight:900;">${escapeHtml(shopName)}</div>
      <div style="font-size:12px;color:#78716c;margin-top:2px;">${escapeHtml(subtitle)}</div>
    </div>`;
}

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type ProductRow = {
  id: number;
  name: string;
  category: string;
  quantity: number;
  purchasePrice: number;
  salePrice: number;
  createdAt: Date | string;
};

// ---------- تصدير جدول البضائع ----------

export function exportProductsExcel(rows: ProductRow[], shopName: string) {
  const data = rows.map((p, i) => ({
    م: i + 1,
    "رقم القطعة": p.id,
    "اسم البضاعة": p.name,
    التصنيف: p.category,
    "الكمية المتوفرة": p.quantity,
    "سعر الشراء": p.purchasePrice,
    "سعر البيع": p.salePrice,
    "الربح المتوقع": Math.round((p.salePrice - p.purchasePrice) * 100) / 100,
    "تاريخ الإضافة": fmtDate(p.createdAt),
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws["!cols"] = [{ wch: 5 }, { wch: 10 }, { wch: 32 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "تسعير البضائع");
  XLSX.writeFile(wb, `بضائع-${shopName}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export async function exportProductsPDF(rows: ProductRow[], shopName: string, currency: string) {
  const host = printHost();
  host.style.width = "1123px";
  const head =
    `<tr style="background:#1c1917;color:#fff;font-weight:800;">` +
    ["م", "رقم القطعة", "اسم البضاعة", "التصنيف", "الكمية", `سعر الشراء (${currency})`, `سعر البيع (${currency})`, `الربح (${currency})`, "تاريخ الإضافة"]
      .map((h) => `<th style="border:1px solid #1c1917;padding:7px 8px;font-size:12px;text-align:right;">${h}</th>`)
      .join("") +
    `</tr>`;
  const body = rows
    .map(
      (p, i) =>
        `<tr style="background:${i % 2 ? "#fafaf9" : "#fff"};">` +
        cell(i + 1) +
        cell(`#${p.id}`) +
        cell(`<b>${escapeHtml(p.name)}</b>`) +
        cell(escapeHtml(p.category)) +
        cell(p.quantity) +
        cell(fmt(p.purchasePrice)) +
        cell(fmt(p.salePrice)) +
        cell(`<b style="color:#059669;">${fmt(p.salePrice - p.purchasePrice)}</b>`) +
        cell(fmtDate(p.createdAt)) +
        `</tr>`,
    )
    .join("");
  host.innerHTML = `
    <div style="padding:24px;">
      ${shopHeader(shopName, `جدول تسعير البضائع — ${fmtDate(new Date())}`)}
      <table style="width:100%;border-collapse:collapse;">${head}${body}</table>
    </div>`;
  await htmlToPdf(host, `بضائع-${new Date().toISOString().slice(0, 10)}.pdf`, { orientation: "landscape", marginMm: 8 });
  host.innerHTML = "";
}

// ---------- فاتورة بيع ----------

type InvoiceItem = { itemName: string; quantity: number; unitPrice: number; total: number };
type SaleLike = {
  id: number;
  customerName: string;
  customerPhone: string;
  total: number;
  paymentType: string;
  createdAt: Date | string;
  items: InvoiceItem[];
};

export async function saleInvoicePDF(
  sale: SaleLike,
  shop: { shopName: string; phone: string; address: string; currency: string },
) {
  const host = printHost();
  host.style.width = "794px";
  const items = sale.items
    .map(
      (i, x) =>
        `<tr>${cell(x + 1)}${cell(escapeHtml(i.itemName))}${cell(i.quantity)}${cell(fmt(i.unitPrice))}${cell(
          `<b>${fmt(i.total)}</b>`,
        )}</tr>`,
    )
    .join("");
  host.innerHTML = `
    <div style="padding:24px;">
      ${shopHeader(shop.shopName, [shop.address, shop.phone ? `هاتف: ${escapeHtml(shop.phone)}` : ""].filter(Boolean).join(" — "))}
      <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
        <tr>
          ${cell(`<b>فاتورة بيع رقم ${sale.id}</b>`)}
          ${cell(fmtDateTime(sale.createdAt))}
          ${cell(sale.customerName ? `العميل: <b>${escapeHtml(sale.customerName)}</b> ${escapeHtml(sale.customerPhone)}` : "عميل نقدي")}
          ${cell(sale.paymentType === "debt" ? "الدفع: <b style='color:#b91c1c;'>آجل</b>" : "الدفع: نقداً")}
        </tr>
      </table>
      <table style="width:100%;border-collapse:collapse;">
        <tr style="background:#1c1917;color:#fff;font-weight:800;">
          <th style="border:1px solid #1c1917;padding:7px 8px;font-size:12px;text-align:right;">م</th>
          <th style="border:1px solid #1c1917;padding:7px 8px;font-size:12px;text-align:right;">الصنف</th>
          <th style="border:1px solid #1c1917;padding:7px 8px;font-size:12px;text-align:right;">الكمية</th>
          <th style="border:1px solid #1c1917;padding:7px 8px;font-size:12px;text-align:right;">السعر</th>
          <th style="border:1px solid #1c1917;padding:7px 8px;font-size:12px;text-align:right;">الإجمالي</th>
        </tr>
        ${items}
      </table>
      <div style="margin-top:14px;text-align:left;font-size:18px;font-weight:900;color:#b45309;">
        الإجمالي: ${fmt(sale.total)} ${escapeHtml(shop.currency)}
      </div>
      <div style="margin-top:20px;text-align:center;font-size:11px;color:#a8a29e;">شكراً لتعاملكم معنا</div>
    </div>`;
  await htmlToPdf(host, `فاتورة-${sale.id}.pdf`, { orientation: "portrait", marginMm: 10 });
  host.innerHTML = "";
}

// ---------- كشف حساب ----------

export async function statementPDF(
  title: string,
  lines: Array<{ label: string; value: string }>,
  shopName: string,
  name: string,
  phone: string,
) {
  const host = printHost();
  host.style.width = "794px";
  const rows = lines
    .map(
      (l) =>
        `<tr>${cell(escapeHtml(l.label))}${cell(`<b>${escapeHtml(l.value)}</b>`, "text-align:left;")}</tr>`,
    )
    .join("");
  host.innerHTML = `
    <div style="padding:24px;">
      ${shopHeader(shopName, `${escapeHtml(title)} — ${fmtDate(new Date())}`)}
      <div style="font-size:14px;font-weight:800;margin-bottom:12px;">
        ${escapeHtml(name)} ${phone ? `<span style="color:#78716c;font-weight:600;">— ${escapeHtml(phone)}</span>` : ""}
      </div>
      <table style="width:100%;border-collapse:collapse;">${rows}</table>
    </div>`;
  await htmlToPdf(host, `كشف-حساب-${name}.pdf`, { orientation: "portrait", marginMm: 12 });
  host.innerHTML = "";
}
