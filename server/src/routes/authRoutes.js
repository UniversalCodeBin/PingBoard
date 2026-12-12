import { Router } from "express";
import { body } from "express-validator";
import * as authController from "../controllers/authController.js";
import requireAuth from "../middleware/auth.js";
import validate from "../middleware/validate.js";

const emailRule = body("email")
  .isString()
  .withMessage("Email is required")
  .bail()
  .trim()
  .isEmail()
  .withMessage("Email must be a valid email address")
  .toLowerCase();

const registerRules = [
  emailRule,
  body("password")
    .isString()
    .withMessage("Password is required")
    .bail()
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters")
    .bail()
    .custom((value) => Buffer.byteLength(value) <= 72)
    .withMessage("Password must be at most 72 bytes"),
];

const loginRules = [
  emailRule,
  body("password").isString().notEmpty().withMessage("Password is required"),
];

const router = Router();

router.post("/register", registerRules, validate, authController.register);
router.post("/login", loginRules, validate, authController.login);
router.post("/logout", requireAuth, authController.logout);
router.get("/me", requireAuth, authController.me);

export default router;
