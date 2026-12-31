const mongoose = require('mongoose')

const profileSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 100, default: '' },
  title: { type: String, trim: true, maxlength: 120, default: '' },
  location: { type: String, trim: true, maxlength: 120, default: '' },
  bio: { type: String, trim: true, maxlength: 1000, default: '' },
  email: { type: String, trim: true, lowercase: true, default: '' },
  experience: { type: String, trim: true, maxlength: 100, default: '' },
  interest: { type: String, trim: true, maxlength: 120, default: '' },
  skills: { type: String, trim: true, maxlength: 1000, default: '' },
  portfolio: { type: String, trim: true, maxlength: 200, default: '' },
  linkedin: { type: String, trim: true, maxlength: 200, default: '' },
  photo: { type: String, maxlength: 2100000, default: '' },
}, { _id: false })

const preferencesSchema = new mongoose.Schema({
  opportunities: { type: Boolean, default: true },
  weeklyDigest: { type: Boolean, default: false },
  productNotes: { type: Boolean, default: true },
  profileVisibility: { type: String, enum: ['Just me', 'Recruiters', 'Public'], default: 'Just me' },
}, { _id: false })

const resumeSchema = new mongoose.Schema({
  fileName: { type: String, maxlength: 255 },
  mimeType: { type: String, maxlength: 120 },
  size: { type: Number, max: 10485760 },
  uploadedAt: { type: Date },
  data: { type: Buffer, select: false },
}, { _id: false })

const activitySchema = new mongoose.Schema({
  type: { type: String, enum: ['Opportunities', 'Your profile', 'Skills', 'Resume', 'Career plan'], required: true },
  text: { type: String, maxlength: 300, required: true },
  createdAt: { type: Date, default: Date.now },
}, { _id: false })

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  emailVerified: { type: Boolean, default: true },
  passwordHash: { type: String, select: false },
  verificationCodeHash: { type: String, select: false },
  verificationCodeExpiresAt: { type: Date, select: false },
  googleId: { type: String, unique: true, sparse: true, select: false },
  profile: { type: profileSchema, default: () => ({}) },
  preferences: { type: preferencesSchema, default: () => ({}) },
  skills: { type: [String], default: [] },
  roadmap: { type: [mongoose.Schema.Types.Mixed], default: [] },
  savedJobs: { type: [String], default: [] },
  applications: { type: [String], default: [] },
  resume: { type: resumeSchema, default: undefined },
  activity: { type: [activitySchema], default: [] },
  resetTokenHash: { type: String, select: false },
  resetExpiresAt: { type: Date, select: false },
  resetCodeHash: { type: String, select: false },
  resetCodeExpiresAt: { type: Date, select: false },
}, { timestamps: true, minimize: false })

module.exports = mongoose.models.User || mongoose.model('User', userSchema)
