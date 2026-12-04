import { Router } from 'express';
import { query } from '../db';
import { requireAuth } from '../middleware/requireAuth';
import { requireRole } from '../middleware/requireRole';
import { hashPassword, MAX_PASSWORD_BYTES, MIN_PASSWORD_LENGTH } from '../auth/password';

export const usersRouter = Router();

const ALLOWED_ROLES = new Set(['admin', 'petugas', 'pimpinan']);

/**
 * Daftar semua akun pengguna (tanpa password_hash) — khusus admin.
 */
usersRouter.get('/users', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const result = await query<{
      id: number;
      username: string;
      full_name: string;
      role: string;
      is_active: boolean;
      last_login_at: string | null;
      created_at: string;
    }>(
      `SELECT u.id, u.username, u.full_name, r.name AS role, u.is_active, u.last_login_at, u.created_at
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ORDER BY u.id ASC`
    );
    res.json({ data: result.rows });
  } catch (err) {
    next(err);
  }
});

/**
 * Buat akun pengguna baru — khusus admin.
 */
usersRouter.post('/users', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = typeof body.role === 'string' ? body.role.trim().toLowerCase() : '';

    if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
      res.status(400).json({ error: 'Username harus 3-50 karakter (huruf, angka, titik, _ atau -).' });
      return;
    }
    if (fullName.length < 2 || fullName.length > 150) {
      res.status(400).json({ error: 'Nama lengkap harus 2-150 karakter.' });
      return;
    }
    if (!ALLOWED_ROLES.has(role)) {
      res.status(400).json({ error: 'Role tidak valid. Pilih admin, petugas, atau pimpinan.' });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({ error: `Password minimal ${MIN_PASSWORD_LENGTH} karakter.` });
      return;
    }
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      res.status(400).json({ error: `Password maksimal ${MAX_PASSWORD_BYTES} byte.` });
      return;
    }

    const roleRes = await query<{ id: number }>('SELECT id FROM roles WHERE name = $1', [role]);
    if (roleRes.rows.length === 0) {
      res.status(400).json({ error: 'Role tidak ditemukan di database.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const insertRes = await query<{
      id: number;
      username: string;
      full_name: string;
      is_active: boolean;
      created_at: string;
    }>(
      `INSERT INTO users (role_id, username, password_hash, full_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, full_name, is_active, created_at`,
      [roleRes.rows[0].id, username, passwordHash, fullName]
    );

    res.status(201).json({
      data: {
        ...insertRes.rows[0],
        role,
        last_login_at: null,
      },
    });
  } catch (err) {
    const pgErr = err as { code?: string };
    if (pgErr.code === '23505') {
      res.status(400).json({ error: 'Username sudah terdaftar. Gunakan username lain.' });
      return;
    }
    next(err);
  }
});

/**
 * Ubah role atau status aktif akun — khusus admin.
 */
usersRouter.put('/users/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'ID user tidak valid.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const role = typeof body.role === 'string' ? body.role.trim().toLowerCase() : undefined;
    const isActive = typeof body.is_active === 'boolean' ? body.is_active : undefined;

    if (role === undefined && isActive === undefined) {
      res.status(400).json({ error: 'Tidak ada perubahan yang dikirim.' });
      return;
    }

    if (req.user?.id === targetId && isActive === false) {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
      return;
    }

    let roleId: number | undefined;
    if (role !== undefined) {
      if (!ALLOWED_ROLES.has(role)) {
        res.status(400).json({ error: 'Role tidak valid.' });
        return;
      }
      const roleRes = await query<{ id: number }>('SELECT id FROM roles WHERE name = $1', [role]);
      if (roleRes.rows.length === 0) {
        res.status(400).json({ error: 'Role tidak ditemukan.' });
        return;
      }
      roleId = roleRes.rows[0].id;
    }

    const updated = await query<{
      id: number;
      username: string;
      full_name: string;
      is_active: boolean;
      last_login_at: string | null;
      created_at: string;
    }>(
      `UPDATE users
       SET role_id = COALESCE($1, role_id),
           is_active = COALESCE($2, is_active)
       WHERE id = $3
       RETURNING id, username, full_name, is_active, last_login_at, created_at`,
      [roleId ?? null, isActive ?? null, targetId]
    );

    if (updated.rows.length === 0) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const roleNameRes = await query<{ name: string }>(
      `SELECT r.name FROM roles r JOIN users u ON u.role_id = r.id WHERE u.id = $1`,
      [targetId]
    );

    res.json({
      data: {
        ...updated.rows[0],
        role: roleNameRes.rows[0]?.name ?? role ?? 'petugas',
      },
    });
  } catch (err) {
    next(err);
  }
});
