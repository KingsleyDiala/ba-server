// Main content CSS
const mainStyles = `
  <style>
    body {
      font-family: 'Arial', sans-serif;
      margin: 0;
      color: #333;
    }
    .invoice-container {
      max-width: 800px;
      margin: 0;
      background: #fff;
      padding: 20px;
    }
    .invoice-details{
      display: flex;
      justify-content: space-between;
      margin-bottom: 10px;
      width: 100%
    }
      .client-details {
      display: flex;
      justify-content: space-between;
      margin-bottom: 40px;
      width: 100%
    }
    .invoice-details div, .client-details div {
      flex: 1;
    }
    .invoice-details h2, .client-details h2 {
      font-size: 16px;
      margin-bottom: 10px;
      color: #2c3e50;
    }
    .invoice-details p, .client-details p {
      margin: 5px 0;
      font-size: 12px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
      table-layout: fixed;
    }
    th, td {
      padding: 10px;
      text-align: left;
      border-bottom: 1px solid #e0e0e0;
      font-size: 12px;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    th.description-col, td.description-col {
      width: 40%;
      min-width: 200px;
    }
    th {
      background-color: #2c3e50;
      color: #fff;
      font-weight: normal;
    }
    td {
      font-size: 12px;
    }
    .total {
      text-align: right;
      font-size: 14px;
      font-weight: bold;
      margin-top: 20px;
    }
    @media print {
      body {
        padding: 0;
      }
      .invoice-container {
        box-shadow: none;
        border: none;
      }
    }
    .company-info {
        display: flex;
        border-bottom: 1px solid rgba(0,0,0, 1);
        align-items: end;
        font-size: 3px;
        padding-top: 10px;
        p {
          font-size: 10px;
          margin: 0;
          padding: 0;
        }
      }
      .invoice-info {
          text-align: end;
      }
      .additional-info {
        display: flex;
        flex-direction: column;
        gap: 5px;
        align-items: end;
        width: 100%;
      }
      .opening-hours: {
        text-align: end;
        width: 100%;
      }
      .grid-2col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        width: 100%;
        text-align: end;
        font-size: 2px;
        gap: 0;
        row-gap: 0;
        column-gap: 0;
        p {
          margin: 0 !important;
          padding: 0 !important;
          font-size: 10px;
        }
        h2 {
          grid-column: 1 / -1;
          text-align: end;
          margin-bottom: 3px;
          font-size: 14px;
        } 
      }
    .totals-grid-container {
      display: flex;
      justify-content: end;
      width: 100%
    }
    .totals-grid {
      display: grid;
      grid-template-columns: 1fr 200px;
      gap: 0;
      width: 60%;
      border-top: 1px solid #e0e0e0;
      border-bottom: 1px solid #e0e0e0;
      font-size: 14px;
    }
    .totals-grid-label {
      text-align: right;
      padding: 10px 10px 10px 0;
      border-right: 1px solid #e0e0e0;
    }
    .totals-grid-value {
      text-align: right;
      padding: 10px 0 10px 10px;
      background: #fff;
    }
    .totals-grid-row:not(:last-child) {
      border-bottom: 1px solid #e0e0e0;
    }
    .total-amount {
      font-weight: bold;
      color: #2c3e50;
      background: #f5f7fa;
    }
    .payment-section {
      margin-top: 30px;
      width: 100%;
    }
    .payment-flex {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .payment-title {
      font-size: 13px;
      font-weight: bold;
    }
    .payment-method {
      font-size: 12px;
      color: #333;
      border-radius: 4px;
    }
    .payment-bank {
      display: block;
      margin-top: 8px;
    }
    .notes-section {
      margin-top: 25px;
    }
    .notes-title {
      font-size: 13px;
      color: #2c3e50;
      font-weight: bold;
      margin-bottom: 5px;
    }
    .notes-content {
      font-size: 11px;
      color: #555;
      line-height: 1.6;
    }
  </style>
`;

// Footer template with inline CSS
const transactionInvoiceFooterTemplate = `
  <div style="width: 100%; font-family: Arial, sans-serif; font-size: 8px; color: #777; text-align: center; padding: 10px 40px; border-top: 1px solid #e0e0e0;">
    <p style="margin: 2px 0;">Vielen Dank für Ihr Vertrauen!</p>
    <p style="margin: 2px 0;">Zahlungsbedingungen: Zahlung fällig innerhalb von <%= invoice.paymentTerms || '14' %> Tagen</p>
    <span style="float: right;">Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span>
  </div>
`;

// Main content template with header merged into body
const transactionInvoiceBodyTemplate = `
<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Rechnung</title>
    ${mainStyles}
  </head>
  <body>
    <div class="invoice-container">
      <div style="width: 100%; padding-bottom: 10px; font-family: Arial, sans-serif; color: #2c3e50; border-bottom: 1px solid #e0e0e0; display: flex; align-items: center; justify-content: space-between;">
        <img src="<%= company.logo %>" style="max-width: 200px; vertical-align: middle;">
        <h1 style="font-size: 32px; margin: 0; color: #2c3e50;">RECHNUNG</h1>
      </div>
      <div class="invoice-details">
        <div class="company-info">
          <p><%= company.name %> - <%= company.address %>, - <%= company.cityStateZip %></p>
          <% if (company.steuernummer || company.ustIdNr) { %>
            <p style="font-size: 10px; margin-top: 5px; color: #666;">
              <% if (company.steuernummer) { %>Steuernummer: <%= company.steuernummer %><br><% } %>
              <% if (company.ustIdNr) { %>USt-IdNr.: <%= company.ustIdNr %><% } %>
            </p>
          <% } %>
        </div>
        <div class="invoice-info">
          <h2>Rechnungsdetails</h2>
          <p>Rechnungsnummer: <%= invoice.numberFormatted || invoice.number %></p>
          <p>Datum: <%= invoice.date %></p>
          <p>Fälligkeitsdatum: <%= invoice.dueDate %></p>
          <% if (invoice.leistungszeitraum) { %>
            <p>Leistungszeitraum: <%= invoice.leistungszeitraum %></p>
          <% } %>
        </div>
      </div>
      <div class="client-details">
        <div>
          <p><%= client.salutation %></p>
          <p><%= client.name %></p>
          <p><%= client.address %></p>
          <p><%= client.cityStateZip %></p>
        </div>
        <div class="additional-info">
          <div class="bank-info grid-2col">
            <h2>Bankdetails</h2>
            <p class="payment-title">Bank:</p><p><%= company.bankName || 'Deutschen Bank' %></p>
            <p class="payment-title">BIC:</p><p><%= company.bic || 'HELADEF1ILK' %></p>
            <p class="payment-title">IBAN:</p><p><%= company.iban || 'DE22 2938 2938 2017 5931 92' %></p>
          </div>
          <div class="opening-hours grid-2col">
            <h2>Sprechzeiten</h2>
            <p>Mo:</p><p>08:00 bis 17:00 Uhr</p>
            <p>Di:</p><p>08:00 bis 18:00 Uhr</p>
            <p>Mi:</p><p>08:00 bis 17:00 Uhr</p>
            <p>Do:</p><p>08:00 bis 18:00 Uhr</p>
            <p>Fr:</p><p>08:00 bis 16:00 Uhr</p>
          </div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th class="description-col">Beschreibung</th>
            <th>Menge</th>
            <th>Einzelpreis</th>
            <th>Gesamt</th>
          </tr>
        </thead>
        <tbody>
          <% items.forEach(item => { %>
            <tr>
              <td class="description-col"><%= item.description %></td>
              <td><%= item.quantity %></td>
              <td>€<%= item.unitPrice.toFixed(2) %></td>
              <td>€<%= item.total.toFixed(2) %></td>
            </tr>
          <% }) %>
        </tbody>
      </table>
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div class="totals-grid-container">
          <div class="totals-grid">
            <div class="totals-grid-label totals-grid-row">Zwischensumme</div>
            <div class="totals-grid-value totals-grid-row">
              €<%= items.reduce((sum, item) => sum + item.total, 0).toFixed(2) %>
            </div>
            <div class="totals-grid-label totals-grid-row">MwSt. (<%= typeof invoice.taxRate === 'number' ? (invoice.taxRate * 100).toFixed(0) : '19' %>%)</div>
            <div class="totals-grid-value totals-grid-row">
              €<%= (
                typeof invoice.taxRate === 'number'
                  ? items.reduce((sum, item) => sum + item.total, 0) * invoice.taxRate
                  : items.reduce((sum, item) => sum + item.total, 0) * 0.19
              ).toFixed(2) %>
            </div>
            <div class="totals-grid-label totals-grid-row total-amount">Gesamtsumme</div>
            <div class="totals-grid-value totals-grid-row total-amount">
              €<%= (
                typeof invoice.taxRate === 'number'
                  ? items.reduce((sum, item) => sum + item.total, 0) * (1 + invoice.taxRate)
                  : items.reduce((sum, item) => sum + item.total, 0) * 1.19
              ).toFixed(2) %>
            </div>
          </div>
        </div>

        <div class="payment-section">
          <div class="payment-flex">
            <div class="payment-title">
              Zahlungsmethode
            </div>
            <div class="payment-method">
              <%= invoice.paymentMethod || 'Überweisung auf das folgende Bankkonto:' %>
              <br>
              <span class="payment-bank">
                <strong>Bank:</strong> <%= company.bankName || 'Deutschen Bank' %><br>
                <strong>BIC:</strong> <%= company.bic || 'HELADEF1ILK' %><br>
                <strong>IBAN:</strong> <%= company.iban || 'DE22 2938 2938 2017 5931 92' %>
              </span>
            </div>
          </div>
          <div class="notes-section">
            <div class="notes-title">
              Hinweise / Allgemeine Geschäftsbedingungen
            </div>
            <div class="notes-content">
              <%= invoice.notes || 'Bitte begleichen Sie den Rechnungsbetrag unter Angabe der Rechnungsnummer innerhalb der angegebenen Zahlungsfrist. Es gelten unsere Allgemeinen Geschäftsbedingungen, die auf Anfrage gerne zugesandt werden. Bei Fragen zur Rechnung stehen wir Ihnen gerne zur Verfügung.' %>
              <br><br>
              <small style="color: #888;">Diese Rechnung wurde erstellt gemäß §14 UStG.</small>
            </div>
          </div>
        </div>
        
      </div>
    </div>
  </body>
</html>
`;

export { transactionInvoiceFooterTemplate, transactionInvoiceBodyTemplate };

// Define interfaces for type safety
interface Company {
  logo: string;
  name: string;
  address: string;
  cityStateZip: string;
  email: string;
  phone: string;
  steuernummer?: string; // Tax number
  ustIdNr?: string; // VAT ID
  bankName?: string; // Bank name
  bic?: string; // BIC code
  iban?: string; // IBAN
}

interface Client {
  name: string;
  address: string;
  cityStateZip: string;
  salutation?: string;
}

interface Invoice {
  number: string;
  numberFormatted?: string; // RE-2025-00001 format
  date: string;
  dueDate: string;
  paymentTerms?: string;
  leistungszeitraum?: string; // Service period
  taxRate?: number; // Tax rate (default 0.19)
  paymentMethod?: string; // Payment method description
  notes?: string; // Additional notes
}

interface Item {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface TTrainingInvoiceData {
  company: Company;
  client: Client;
  invoice: Invoice;
  items: Item[];
}
