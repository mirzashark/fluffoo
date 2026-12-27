import express from 'express';
import db from '../db/database.js';
import { authenticateToken, requireStaffRole } from '../middleware/auth.js';

const router = express.Router();

// Public: Get storefront settings
router.get('/', (req, res) => {
  try {
    const rows = db.prepare('SELECT key, value FROM site_settings').all();
    const settings = Object.fromEntries(rows.map(r => [r.key, r.value]));
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin: Update settings
router.put('/admin', authenticateToken, requireStaffRole('super_admin'), (req, res) => {
  try {
    const { settings } = req.body;
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ success: false, error: 'Settings object is required.' });
    }

    const stmt = db.prepare('INSERT OR REPLACE INTO site_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)');
    for (const [key, val] of Object.entries(settings)) {
      stmt.run(key, String(val));
    }

    res.json({ success: true, message: 'Settings saved successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin: Sync Cuddle Moments Gallery directly from Instagram Graph API
router.post('/admin/instagram-sync', authenticateToken, requireStaffRole('super_admin', 'product_manager'), async (req, res) => {
  try {
    const { access_token, handle = 'fluffoo.pk', limit = 10 } = req.body || {};
    const token = String(access_token || '').trim();
    if (!token) {
      return res.status(400).json({ success: false, error: 'Instagram Graph API access_token is required.' });
    }
    const cleanHandle = String(handle || 'fluffoo.pk').replace(/^@+/, '').trim() || 'fluffoo.pk';
    const url = `https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink&limit=${Math.min(20, Math.max(1, Number(limit) || 10))}&access_token=${encodeURIComponent(token)}`;
    const igRes = await fetch(url);
    const igData = await igRes.json();
    if (!igRes.ok || igData.error) {
      return res.status(400).json({
        success: false,
        error: igData?.error?.message || 'Failed to fetch media from Instagram Graph API.'
      });
    }

    const items = (igData.data || [])
      .map(m => {
        const img = m.media_type === 'VIDEO' ? (m.thumbnail_url || m.media_url) : m.media_url;
        if (!img) return null;
        const shortCap = (m.caption || '').split('\n')[0].trim().slice(0, 70);
        return {
          image_url: img,
          caption: shortCap ? `@${cleanHandle} • ${shortCap}` : `@${cleanHandle}`,
          post_url: m.permalink || `https://instagram.com/${cleanHandle}`
        };
      })
      .filter(Boolean);

    if (!items.length) {
      return res.status(400).json({ success: false, error: 'No usable images/videos returned from Instagram.' });
    }

    const stmt = db.prepare('INSERT OR REPLACE INTO site_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)');
    stmt.run('instagram_handle', cleanHandle);
    stmt.run('cuddle_moments_gallery', JSON.stringify(items));

    res.json({ success: true, count: items.length, handle: cleanHandle, items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
