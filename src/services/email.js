import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import { escapeHtml } from './seo.js';

let cachedTransporter = null;
let cachedConfigKey = '';
let tlsFallbackActive = false;

function isTlsCertError(err) {
  return /certificate|self[- ]signed|unable to verify|DEPTH_ZERO_SELF_SIGNED_CERT|CERT_HAS_EXPIRED|ERR_TLS_CERT_ALTNAME_INVALID/i.test(
    `${err?.code || ''} ${err?.message || ''}`
  );
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE !== undefined
    ? String(process.env.SMTP_SECURE).toLowerCase() === 'true'
    : port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM?.trim() || (user ? `"Fluffoo Cuddles Forever" <${user}>` : '');
  const ownerEmail = process.env.OWNER_EMAIL?.trim() || user || '';

  return { host, port, secure, user, pass, from, ownerEmail };
}

function getTransporter(allowSelfSigned = false) {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return null;
  }

  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${allowSelfSigned}`;
  if (cachedTransporter && cachedConfigKey === key) {
    return cachedTransporter;
  }

  const transportOptions = {
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass
    }
  };

  if (allowSelfSigned) {
    transportOptions.tls = { rejectUnauthorized: false };
  }

  cachedTransporter = nodemailer.createTransport(transportOptions);
  cachedConfigKey = key;
  return cachedTransporter;
}

/**
 * Verify SMTP connection using configured credentials.
 */
export async function verifySmtp() {
  const transporter = getTransporter(tlsFallbackActive);
  if (!transporter) {
    return { ok: false, error: 'SMTP is not configured (missing SMTP_HOST, SMTP_USER, or SMTP_PASS).' };
  }

  try {
    await transporter.verify();
    return { ok: true, tlsFallback: tlsFallbackActive };
  } catch (err) {
    if (!tlsFallbackActive && isTlsCertError(err)) {
      try {
        const fallbackTransporter = getTransporter(true);
        await fallbackTransporter.verify();
        tlsFallbackActive = true;
        return { ok: true, tlsFallback: true };
      } catch (fallbackErr) {
        return { ok: false, error: fallbackErr.message };
      }
    }
    return { ok: false, error: err.message };
  }
}

/**
 * Non-blocking email sender that logs errors without throwing.
 */
export async function sendEmail({ to, subject, html, text, attachments }) {
  if (!to || !String(to).trim()) {
    return { ok: false, skipped: true, reason: 'No recipient address' };
  }

  const cfg = getSmtpConfig();
  const transporter = getTransporter(tlsFallbackActive);
  if (!transporter) {
    console.warn(`[Email] Skipped "${subject}" — SMTP credentials not configured.`);
    return { ok: false, skipped: true, reason: 'SMTP not configured' };
  }

  const mailOptions = {
    from: cfg.from,
    to: String(to).trim(),
    subject,
    html,
    text,
    ...(Array.isArray(attachments) && attachments.length > 0 ? { attachments } : {})
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    if (!tlsFallbackActive && isTlsCertError(err)) {
      try {
        const fallbackTransporter = getTransporter(true);
        const info = await fallbackTransporter.sendMail(mailOptions);
        tlsFallbackActive = true;
        return { ok: true, messageId: info.messageId, tlsFallback: true };
      } catch (fallbackErr) {
        console.error(`[Email] Failed to send "${subject}" to ${to}:`, fallbackErr.message);
        return { ok: false, error: fallbackErr.message };
      }
    }
    console.error(`[Email] Failed to send "${subject}" to ${to}:`, err.message);
    return { ok: false, error: err.message };
  }
}

function formatCurrency(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-PK')}`;
}

function renderEmailLayout({ title, subtitle, bodyHtml, ctaLabel, ctaUrl }) {
  const safeTitle = escapeHtml(title);
  const safeSubtitle = subtitle ? escapeHtml(subtitle) : '';
  const ctaBlock = ctaLabel && ctaUrl
    ? `<div style="margin:28px 0 8px;text-align:center;">
         <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#e85d75;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 26px;border-radius:999px;">${escapeHtml(ctaLabel)}</a>
       </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#fdf6f7;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2d2226;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fdf6f7;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #f4dde2;">
          <tr>
            <td style="background:linear-gradient(135deg,#e85d75 0%,#f08a9d 100%);padding:26px 32px;text-align:center;">
              <div style="font-size:24px;font-weight:800;letter-spacing:0.5px;color:#ffffff;">Fluffoo</div>
              <div style="font-size:12px;color:#fff2f4;margin-top:4px;letter-spacing:1px;text-transform:uppercase;">Cuddles Forever</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <h1 style="margin:0 0 6px;font-size:20px;line-height:1.3;color:#2d2226;">${safeTitle}</h1>
              ${safeSubtitle ? `<p style="margin:0 0 20px;font-size:14px;color:#7a666c;">${safeSubtitle}</p>` : '<div style="height:12px;"></div>'}
              <div style="font-size:14px;line-height:1.6;color:#3d2f34;">
                ${bodyHtml}
              </div>
              ${ctaBlock}
            </td>
          </tr>
          <tr>
            <td style="background:#fff9fa;padding:18px 32px;border-top:1px solid #f4dde2;text-align:center;font-size:12px;color:#8c767c;">
              Fluffoo &mdash; Plushies &amp; Cozy Gifts Across Pakistan<br>
              Need help? Reply to this email or reach us at <a href="mailto:hello@fluffoo.pk" style="color:#e85d75;text-decoration:none;">hello@fluffoo.pk</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function resolveItemImages(items = [], cleanBase = 'https://fluffoo.pk') {
  const attachments = [];
  const resolvedItems = items.map((item, idx) => {
    const rawImage = item.product_image || item.image_url || '';
    if (!rawImage || typeof rawImage !== 'string') {
      return { ...item, _imgSrc: null };
    }

    const trimmed = rawImage.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return { ...item, _imgSrc: trimmed };
    }

    const relativePath = trimmed.replace(/^\/+/, '');
    const diskPath = path.join(process.cwd(), relativePath);
    if (fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
      const cid = `prod_img_${idx}@fluffoo.pk`;
      attachments.push({
        filename: path.basename(diskPath),
        path: diskPath,
        cid
      });
      return { ...item, _imgSrc: `cid:${cid}` };
    }

    return {
      ...item,
      _imgSrc: `${cleanBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
    };
  });

  return { resolvedItems, attachments };
}

function buildItemsTableHtml(items = []) {
  const rows = items.map((item) => {
    const name = escapeHtml(item.product_name || item.name || 'Plushie');
    const variation = item.variation_name ? `<div style="font-size:12px;color:#7a666c;">${escapeHtml(item.variation_name)}</div>` : '';
    const qty = Number(item.quantity || 1);
    const lineTotal = item.line_total !== undefined ? item.line_total : (Number(item.unit_price || 0) * qty);
    const thumbCell = item._imgSrc
      ? `<td style="padding:10px 10px 10px 0;width:56px;vertical-align:middle;">
           <img src="${escapeHtml(item._imgSrc)}" alt="${name}" width="56" height="56" style="width:56px;height:56px;border-radius:10px;object-fit:cover;display:block;border:1px solid #f4dde2;">
         </td>`
      : '';
    return `<tr>
      <td style="padding:10px 8px;border-bottom:1px solid #f4dde2;">
        <table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
          <tr>
            ${thumbCell}
            <td style="vertical-align:middle;">
              <div style="font-weight:600;color:#2d2226;">${name}</div>
              ${variation}
            </td>
          </tr>
        </table>
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #f4dde2;text-align:center;vertical-align:middle;">${qty}</td>
      <td style="padding:10px 8px;border-bottom:1px solid #f4dde2;text-align:right;font-weight:600;vertical-align:middle;">${formatCurrency(lineTotal)}</td>
    </tr>`;
  }).join('');

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:16px 0;font-size:13px;">
    <thead>
      <tr style="background:#fff5f7;color:#7a666c;text-transform:uppercase;font-size:11px;">
        <th style="padding:8px;text-align:left;border-bottom:1px solid #f4dde2;">Item</th>
        <th style="padding:8px;text-align:center;border-bottom:1px solid #f4dde2;">Qty</th>
        <th style="padding:8px;text-align:right;border-bottom:1px solid #f4dde2;">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function buildOrderTotalsHtml(order) {
  const discountRow = Number(order.discount_amount || 0) > 0
    ? `<tr><td style="padding:4px 0;color:#2e7d32;">Discount${order.coupon_code ? ` (${escapeHtml(order.coupon_code)})` : ''}:</td><td style="padding:4px 0;text-align:right;color:#2e7d32;">-${formatCurrency(order.discount_amount)}</td></tr>`
    : '';
  const deliveryText = Number(order.delivery_charge || 0) === 0 ? 'FREE' : formatCurrency(order.delivery_charge);

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:12px 0;font-size:13px;">
    <tr><td style="padding:4px 0;color:#7a666c;">Subtotal:</td><td style="padding:4px 0;text-align:right;">${formatCurrency(order.subtotal)}</td></tr>
    ${discountRow}
    <tr><td style="padding:4px 0;color:#7a666c;">Delivery:</td><td style="padding:4px 0;text-align:right;">${deliveryText}</td></tr>
    <tr><td style="padding:8px 0 0;border-top:1px solid #f4dde2;font-weight:700;font-size:15px;">Total Payable:</td><td style="padding:8px 0 0;border-top:1px solid #f4dde2;text-align:right;font-weight:700;font-size:15px;color:#e85d75;">${formatCurrency(order.total_payable)}</td></tr>
  </table>`;
}

/**
 * Send Order Confirmation to customer (if email provided) AND New Order Alert to OWNER_EMAIL.
 */
export async function notifyOrderPlaced(order, items = [], baseUrl = 'https://fluffoo.pk') {
  const cleanBase = String(baseUrl || 'https://fluffoo.pk').replace(/\/$/, '');
  const trackUrl = `${cleanBase}/track-order.html?order=${encodeURIComponent(order.order_number)}`;
  const paymentLabel = order.payment_method === 'cod' ? 'Cash on Delivery (COD)' : 'Manual Online Payment';
  const { resolvedItems, attachments } = resolveItemImages(items, cleanBase);
  const itemsTable = buildItemsTableHtml(resolvedItems);
  const totalsTable = buildOrderTotalsHtml(order);

  const itemsText = items
    .map((i) => `- ${i.product_name}${i.variation_name ? ` (${i.variation_name})` : ''} x${i.quantity} — ${formatCurrency(i.line_total)}`)
    .join('\n');

  const results = [];

  if (order.customer_email) {
    const customerBody = `
      <p>Hi ${escapeHtml(order.customer_name)},</p>
      <p>Thank you for shopping with <strong>Fluffoo</strong>! We've received your order <strong>#${escapeHtml(order.order_number)}</strong> and our team is preparing it with care.</p>
      <div style="background:#fff9fa;border:1px solid #f4dde2;border-radius:10px;padding:12px 16px;margin:14px 0;font-size:13px;">
        <div><strong>Order Number:</strong> ${escapeHtml(order.order_number)}</div>
        <div><strong>Payment Method:</strong> ${escapeHtml(paymentLabel)}</div>
        <div><strong>Delivery Address:</strong> ${escapeHtml(order.delivery_address)}, ${escapeHtml(order.area)}, ${escapeHtml(order.city)}</div>
      </div>
      ${itemsTable}
      ${totalsTable}
      ${order.payment_method === 'manual_online'
        ? '<p style="font-size:13px;color:#7a666c;">If you haven\'t uploaded your payment proof yet, you can do so from the order confirmation or tracking page.</p>'
        : ''}
    `;

    const customerHtml = renderEmailLayout({
      title: `Order Confirmed — #${order.order_number}`,
      subtitle: 'Thank you for your Fluffoo order!',
      bodyHtml: customerBody,
      ctaLabel: 'Track Your Order',
      ctaUrl: trackUrl
    });

    const customerText = `Hi ${order.customer_name},\n\nThank you for your Fluffoo order #${order.order_number}!\nPayment Method: ${paymentLabel}\nDelivery: ${order.delivery_address}, ${order.area}, ${order.city}\n\nItems:\n${itemsText}\n\nTotal Payable: ${formatCurrency(order.total_payable)}\n\nTrack your order: ${trackUrl}`;

    results.push(await sendEmail({
      to: order.customer_email,
      subject: `Fluffoo Order Confirmation #${order.order_number}`,
      html: customerHtml,
      text: customerText,
      attachments
    }));
  }

  const { ownerEmail } = getSmtpConfig();
  if (ownerEmail) {
    const ownerBody = `
      <p>A new order has been placed on Fluffoo!</p>
      <div style="background:#fff9fa;border:1px solid #f4dde2;border-radius:10px;padding:12px 16px;margin:14px 0;font-size:13px;">
        <div><strong>Order Number:</strong> ${escapeHtml(order.order_number)}</div>
        <div><strong>Customer:</strong> ${escapeHtml(order.customer_name)} (${escapeHtml(order.customer_phone)})</div>
        ${order.customer_email ? `<div><strong>Email:</strong> ${escapeHtml(order.customer_email)}</div>` : ''}
        <div><strong>Address:</strong> ${escapeHtml(order.delivery_address)}, ${escapeHtml(order.area)}, ${escapeHtml(order.city)}</div>
        <div><strong>Payment:</strong> ${escapeHtml(paymentLabel)} (${escapeHtml(order.payment_status)})</div>
        ${order.order_notes ? `<div><strong>Customer Notes:</strong> ${escapeHtml(order.order_notes)}</div>` : ''}
      </div>
      ${itemsTable}
      ${totalsTable}
    `;

    const ownerHtml = renderEmailLayout({
      title: `New Order #${order.order_number} — ${formatCurrency(order.total_payable)}`,
      subtitle: `${order.customer_name} • ${order.city}`,
      bodyHtml: ownerBody,
      ctaLabel: 'Open Admin Dashboard',
      ctaUrl: `${cleanBase}/admin/`
    });

    const ownerText = `New Order #${order.order_number}\nCustomer: ${order.customer_name} (${order.customer_phone})\nCity: ${order.city}\nAddress: ${order.delivery_address}, ${order.area}\nPayment: ${paymentLabel} (${order.payment_status})\n\nItems:\n${itemsText}\n\nTotal Payable: ${formatCurrency(order.total_payable)}`;

    results.push(await sendEmail({
      to: ownerEmail,
      subject: `[New Order] #${order.order_number} — ${formatCurrency(order.total_payable)} (${order.city})`,
      html: ownerHtml,
      text: ownerText,
      attachments
    }));
  }

  return results;
}

/**
 * Send Payment Proof Alert to OWNER_EMAIL.
 */
export async function notifyPaymentProofUploaded(order, proof = {}) {
  const { ownerEmail } = getSmtpConfig();
  if (!ownerEmail) return { ok: false, skipped: true, reason: 'OWNER_EMAIL not configured' };

  const bodyHtml = `
    <p>A customer has uploaded a manual payment proof requiring verification.</p>
    <div style="background:#fff9fa;border:1px solid #f4dde2;border-radius:10px;padding:12px 16px;margin:14px 0;font-size:13px;">
      <div><strong>Order Number:</strong> ${escapeHtml(order.order_number)}</div>
      <div><strong>Customer:</strong> ${escapeHtml(order.customer_name)} (${escapeHtml(order.customer_phone)})</div>
      <div><strong>Amount Payable:</strong> ${formatCurrency(order.total_payable)}</div>
      <div><strong>Payment Service:</strong> ${escapeHtml(proof.payment_service || 'Bank Transfer')}</div>
      <div><strong>Transaction Ref:</strong> ${escapeHtml(proof.transaction_ref || 'N/A')}</div>
    </div>
    <p style="font-size:13px;color:#7a666c;">Please review the proof in the Fluffoo Admin panel to approve or reject the payment.</p>
  `;

  const html = renderEmailLayout({
    title: `Payment Proof Uploaded — #${order.order_number}`,
    subtitle: `${order.customer_name} • ${formatCurrency(order.total_payable)}`,
    bodyHtml
  });

  const text = `Payment Proof Uploaded for Order #${order.order_number}\nCustomer: ${order.customer_name} (${order.customer_phone})\nAmount: ${formatCurrency(order.total_payable)}\nService: ${proof.payment_service || 'Bank Transfer'}\nTransaction Ref: ${proof.transaction_ref || 'N/A'}`;

  return sendEmail({
    to: ownerEmail,
    subject: `[Payment Proof] #${order.order_number} — ${formatCurrency(order.total_payable)}`,
    html,
    text
  });
}

/**
 * Send Payment Approved or Rejected email to customer (if email present).
 */
export async function notifyPaymentVerified(order, action, notes = '', baseUrl = 'https://fluffoo.pk') {
  if (!order.customer_email) {
    return { ok: false, skipped: true, reason: 'No customer_email' };
  }

  const cleanBase = String(baseUrl || 'https://fluffoo.pk').replace(/\/$/, '');
  const trackUrl = `${cleanBase}/track-order.html?order=${encodeURIComponent(order.order_number)}`;
  const isApproved = action === 'approve';

  const bodyHtml = isApproved
    ? `
      <p>Hi ${escapeHtml(order.customer_name)},</p>
      <p>Great news! Your payment of <strong>${formatCurrency(order.total_payable)}</strong> for order <strong>#${escapeHtml(order.order_number)}</strong> has been verified and approved.</p>
      <p>Your order is now <strong>confirmed</strong> and will be packed shortly.</p>
      ${notes ? `<p style="font-size:13px;color:#7a666c;"><strong>Note:</strong> ${escapeHtml(notes)}</p>` : ''}
    `
    : `
      <p>Hi ${escapeHtml(order.customer_name)},</p>
      <p>We could not verify the payment proof for your order <strong>#${escapeHtml(order.order_number)}</strong>.</p>
      <div style="background:#fff5f5;border:1px solid #f5c2c7;border-radius:10px;padding:12px 16px;margin:14px 0;font-size:13px;color:#842029;">
        <strong>Reason:</strong> ${escapeHtml(notes || 'Payment proof could not be verified.')}
      </div>
      <p>Please re-upload a clear screenshot or receipt on the order tracking page, or reply to this email for assistance.</p>
    `;

  const html = renderEmailLayout({
    title: isApproved
      ? `Payment Approved — #${order.order_number}`
      : `Payment Verification Issue — #${order.order_number}`,
    subtitle: `Order #${order.order_number}`,
    bodyHtml,
    ctaLabel: 'View Order Status',
    ctaUrl: trackUrl
  });

  const text = isApproved
    ? `Hi ${order.customer_name},\n\nYour payment of ${formatCurrency(order.total_payable)} for order #${order.order_number} has been approved! Your order is now confirmed.\n\nTrack your order: ${trackUrl}`
    : `Hi ${order.customer_name},\n\nWe could not verify the payment proof for order #${order.order_number}.\nReason: ${notes || 'Payment proof could not be verified.'}\n\nPlease re-upload a valid proof at: ${trackUrl}`;

  return sendEmail({
    to: order.customer_email,
    subject: isApproved
      ? `Payment Approved for Order #${order.order_number} — Fluffoo`
      : `Action Needed: Payment Rejected for Order #${order.order_number} — Fluffoo`,
    html,
    text
  });
}

const STATUS_MESSAGES = {
  confirmed: {
    label: 'Confirmed',
    headline: 'Your order is confirmed!',
    message: 'We have confirmed your order and our team is getting your plushies ready.'
  },
  packed: {
    label: 'Packed',
    headline: 'Your order has been packed!',
    message: 'Your Fluffoo order is carefully packed and waiting for courier pickup.'
  },
  shipped: {
    label: 'Shipped',
    headline: 'Your order is on its way!',
    message: 'Your parcel has been handed over to our courier partner.'
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    headline: 'Your order is out for delivery!',
    message: 'Our courier rider is on the way to deliver your Fluffoo package today.'
  },
  delivered: {
    label: 'Delivered',
    headline: 'Your order has been delivered!',
    message: 'We hope your new Fluffoo brings endless cuddles and smiles.'
  },
  cancelled: {
    label: 'Cancelled',
    headline: 'Your order has been cancelled',
    message: 'Your order has been cancelled as requested or due to an issue. Reach out if you have any questions.'
  },
  refunded: {
    label: 'Refunded',
    headline: 'Your order has been refunded',
    message: 'Your refund for this order has been processed.'
  }
};

/**
 * Send order status update email to customer (if email present).
 */
export async function notifyOrderStatusChanged(
  order,
  newStatus,
  trackingNumber = '',
  courierName = '',
  notes = '',
  baseUrl = 'https://fluffoo.pk'
) {
  if (!order.customer_email) {
    return { ok: false, skipped: true, reason: 'No customer_email' };
  }

  const meta = STATUS_MESSAGES[newStatus];
  if (!meta) {
    return { ok: false, skipped: true, reason: `Status ${newStatus} does not trigger customer email` };
  }

  const cleanBase = String(baseUrl || 'https://fluffoo.pk').replace(/\/$/, '');
  const trackUrl = `${cleanBase}/track-order.html?order=${encodeURIComponent(order.order_number)}`;

  const trackingHtml = (courierName || trackingNumber)
    ? `<div style="background:#fff9fa;border:1px solid #f4dde2;border-radius:10px;padding:12px 16px;margin:14px 0;font-size:13px;">
         ${courierName ? `<div><strong>Courier:</strong> ${escapeHtml(courierName)}</div>` : ''}
         ${trackingNumber ? `<div><strong>Tracking Number:</strong> ${escapeHtml(trackingNumber)}</div>` : ''}
       </div>`
    : '';

  const notesHtml = notes
    ? `<p style="font-size:13px;color:#7a666c;"><strong>Note:</strong> ${escapeHtml(notes)}</p>`
    : '';

  const bodyHtml = `
    <p>Hi ${escapeHtml(order.customer_name)},</p>
    <p>${escapeHtml(meta.message)}</p>
    <div style="margin:14px 0;font-size:13px;">
      <strong>Order Number:</strong> #${escapeHtml(order.order_number)}<br>
      <strong>New Status:</strong> ${escapeHtml(meta.label)}
    </div>
    ${trackingHtml}
    ${notesHtml}
  `;

  const html = renderEmailLayout({
    title: `${meta.headline} — #${order.order_number}`,
    subtitle: `Status: ${meta.label}`,
    bodyHtml,
    ctaLabel: 'Track Your Order',
    ctaUrl: trackUrl
  });

  const textParts = [
    `Hi ${order.customer_name},`,
    '',
    meta.message,
    `Order Number: #${order.order_number}`,
    `Status: ${meta.label}`
  ];
  if (courierName) textParts.push(`Courier: ${courierName}`);
  if (trackingNumber) textParts.push(`Tracking Number: ${trackingNumber}`);
  if (notes) textParts.push(`Note: ${notes}`);
  textParts.push('', `Track your order: ${trackUrl}`);

  return sendEmail({
    to: order.customer_email,
    subject: `Order #${order.order_number} Update: ${meta.label} — Fluffoo`,
    html,
    text: textParts.join('\n')
  });
}

/**
 * Send Low Stock Alert to OWNER_EMAIL when ordered items hit <= low_stock_threshold.
 */
export async function notifyLowStock(itemsList = []) {
  if (!Array.isArray(itemsList) || itemsList.length === 0) {
    return { ok: false, skipped: true, reason: 'No low stock items' };
  }

  const { ownerEmail } = getSmtpConfig();
  if (!ownerEmail) return { ok: false, skipped: true, reason: 'OWNER_EMAIL not configured' };

  const rowsHtml = itemsList.map((item) => `
    <tr>
      <td style="padding:8px;border-bottom:1px solid #f4dde2;">
        <strong>${escapeHtml(item.product_name)}</strong>
        ${item.variation_name ? `<div style="font-size:12px;color:#7a666c;">${escapeHtml(item.variation_name)}</div>` : ''}
      </td>
      <td style="padding:8px;border-bottom:1px solid #f4dde2;font-family:monospace;">${escapeHtml(item.sku || 'N/A')}</td>
      <td style="padding:8px;border-bottom:1px solid #f4dde2;text-align:center;font-weight:700;color:${Number(item.new_stock) <= 0 ? '#c62828' : '#e65100'};">${Number(item.new_stock)}</td>
      <td style="padding:8px;border-bottom:1px solid #f4dde2;text-align:center;color:#7a666c;">${Number(item.threshold)}</td>
    </tr>
  `).join('');

  const bodyHtml = `
    <p>The following product(s) reached or fell below their low-stock threshold after a recent order:</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:14px 0;font-size:13px;">
      <thead>
        <tr style="background:#fff5f7;color:#7a666c;text-transform:uppercase;font-size:11px;">
          <th style="padding:8px;text-align:left;border-bottom:1px solid #f4dde2;">Product</th>
          <th style="padding:8px;text-align:left;border-bottom:1px solid #f4dde2;">SKU</th>
          <th style="padding:8px;text-align:center;border-bottom:1px solid #f4dde2;">Remaining</th>
          <th style="padding:8px;text-align:center;border-bottom:1px solid #f4dde2;">Threshold</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  const html = renderEmailLayout({
    title: 'Low Stock Alert',
    subtitle: `${itemsList.length} item(s) need restocking`,
    bodyHtml
  });

  const text = `Low Stock Alert:\n` + itemsList
    .map((i) => `- ${i.product_name}${i.variation_name ? ` (${i.variation_name})` : ''} [${i.sku || 'N/A'}]: ${i.new_stock} left (threshold: ${i.threshold})`)
    .join('\n');

  return sendEmail({
    to: ownerEmail,
    subject: `[Low Stock Alert] ${itemsList.length} Fluffoo item(s) running low`,
    html,
    text
  });
}
