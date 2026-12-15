const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// 1. Sign Up
async function signUp(req, res) {
  try {
    const { username, email, password, fullName, role } = req.body;

    // Validate types (prevent NoSQL injection)
    if (
      [username, email, password, fullName].some(
        (v) => typeof v !== "string" || !v.trim()
      )
    ) {
      return res.status(400).json({ message: "All fields are required." });
    }

    if (password.length < 8) {
      return res
        .status(400)
        .json({ message: "Password must be at least 8 characters." });
    }

    const user = await User.create({
      username, email, fullName, role,
      hashedPassword: await bcrypt.hash(password, 12)
    });

    const { hashedPassword, ...userData } = user.toObject();
    return res.status(201).json(userData);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "Username or Email already exists." });
    if (err.code === "ValidationError") return res.status(400).json({ message: err.message });

    return res.status(500).json({ message: "Internal Server Error" });
  }
}

// 2. Sign In
async function signIn(req, res) {
  try {
    const { username, password } = req.body;

    // Prevent NoSQL injection
    if (typeof username !== "string" || typeof password !== "string") {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const user = await User.findOne({ username }).select("+hashedPassword");

    if (!user) return res.status(401).json({ message: "Invalid credentials." });

    const isMatch = await bcrypt.compare(password, user.hashedPassword);
    if (!isMatch) return res.status(401).json({ message: "Invalid credentials." });

    const token = jwt.sign(
      { _id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    return res.status(200).json({
      accessToken: token,
      user: { _id: user._id, username: user.username, fullName: user.fullName, role: user.role }
    });
  } catch (err) {
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

// 3. Me (Get current user)
async function verifyUser(req, res) {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found." });
    return res.status(200).json({ _id: user._id, username: user.username, fullName: user.fullName, role: user.role });
  } catch (err) {
    return res.status(500).json({ message: "Internal Server Error" });
  }
}

module.exports = { signUp, signIn, verifyUser };
