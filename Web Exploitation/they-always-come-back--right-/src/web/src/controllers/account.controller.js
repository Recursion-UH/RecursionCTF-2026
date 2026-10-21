const prisma = require("../config/database");
const { parsePreferences } = require("../utils/preferences.utils");

exports.updateProfile = async (req, res, next) => {
  try {
    const user = await prisma.user.update({
      where: { id: req.user.userId },
      data: { name: req.body.name, bio: req.body.bio },
      select: { id: true, name: true, bio: true, email: true, role: true },
    });

    if (req.session) {
      req.session.name = user.name;
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

exports.updatePreferences = async (req, res, next) => {
  try {
    const current = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { preferences: true },
    });

    const preferences = {
      ...parsePreferences(current?.preferences),
      ...req.body,
    };

    await prisma.user.update({
      where: { id: req.user.userId },
      data: { preferences },
    });

    if (req.session) {
      req.session.theme = preferences.theme;
    }

    res.cookie("theme", preferences.theme, {
      maxAge: 365 * 24 * 60 * 60 * 1000,
      sameSite: "lax",
    });

    res.status(200).json({
      success: true,
      message: "Preferences updated successfully",
      data: preferences,
    });
  } catch (error) {
    next(error);
  }
};
