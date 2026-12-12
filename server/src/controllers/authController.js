import { matchedData } from "express-validator";
import * as authService from "../services/authService.js";
import HttpError from "../utils/HttpError.js";

export async function register(req, res) {
  const { name, email, password } = matchedData(req);
  const { token, user } = await authService.registerUser(name, email, password);
  res.status(201).json({ token, user });
}

export async function login(req, res) {
  const { email, password } = matchedData(req);
  const { token, user } = await authService.loginUser(email, password);
  res.json({ token, user });
}

export async function logout(req, res) {
  await authService.logoutUser(req.user.id);
  res.status(204).end();
}

export async function me(req, res) {
  const user = await authService.getUserById(req.user.id);
  if (!user) throw new HttpError(401, "Invalid or expired token");
  res.json({ user });
}
