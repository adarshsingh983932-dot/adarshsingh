import jwt from "jsonwebtoken";
import { pool } from "./db.js";

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "2h", issuer: "skillswap-api", audience: "skillswap" });
}

export async function requireAuth(req, res, next) {
  const token = req.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: "Sign in is required." });
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { issuer: "skillswap-api", audience: "skillswap" });
  } catch {
    return res.status(401).json({ error: "Your session is invalid or expired." });
  }
  try {
    const { rows } = await pool.query("SELECT id, full_name, role, user_group, status FROM users WHERE id = $1", [claims.sub]);
    if (!rows[0] || rows[0].status !== "active") return res.status(401).json({ error: "This account is not active." });
    req.user = rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Administrator access is required." });
  next();
}
