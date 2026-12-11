import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import config from "../config/index.js";
import User from "../models/User.js";
import HttpError from "../utils/HttpError.js";

const BCRYPT_COST = 12;
// Compared against when the email is unknown so timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("pingboard-dummy-password", BCRYPT_COST);

export function signToken(userId) {
  return jwt.sign({}, config.jwtSecret, {
    algorithm: "HS256",
    subject: userId,
    expiresIn: config.jwtExpiresIn,
  });
}

export async function registerUser(email, password) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  let user;
  try {
    user = await User.create({ email, passwordHash });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, "Email is already registered");
    throw err;
  }
  return { token: signToken(user.id), user };
}

export async function loginUser(email, password) {
  const user = await User.findOne({ email }).select("+passwordHash");
  const matches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !matches) throw new HttpError(401, "Invalid email or password");
  return { token: signToken(user.id), user };
}

export function getUserById(id) {
  return User.findById(id);
}
