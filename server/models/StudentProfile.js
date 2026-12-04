const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
  {
    // ============================================================
    // USER ACCOUNT
    // ============================================================

    userId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },

    // ============================================================
    // BASIC INFORMATION
    // ============================================================

    name: String,

    email: String,

    workEmail: String,

    phone: String,

    university: String,

    // ============================================================
    // STUDY INFORMATION
    // ============================================================

    studyLevel: {
      type: String,
      enum: [
        'Bachelors',
        'Intermediate',
        'Masters',
        'PHD',
        'Researcher'
      ]
    },

    // Legacy field kept so existing data continues working
    degree: String,

    fieldOfStudy: String,

    semester: String,

    // ============================================================
    // RESEARCH INFORMATION
    // ============================================================

    researchInterest: String,

    // Legacy fields kept for existing researcher matching
    researchArea: String,

    researchTopic: String,

    projectTitle: String,

    // Research interests
    researchInterests: String,

    // Research category / niche
    researchNiches: [String],

    // Custom research niche
    customResearchNiche: String,

    // Research keywords
    researchKeywords: [String],

    // ============================================================
    // SKILLS
    // ============================================================

    skills: [String],

    // ============================================================
    // EXPERIENCE / PREVIOUS RESEARCH
    // ============================================================

    pastWorkExperience: String,

    pastResearch: String,

    // ============================================================
    // RESEARCH PREFERENCE
    // ============================================================

    researchPreference: {
      type: String,
      enum: [
        'free',
        'stipend',
        ''
      ],
      default: ''
    },

    // Legacy field used by existing matching system
    fundingPreference: {
      type: String,
      enum: [
        'free',
        'stipend',
        'either'
      ],
      default: 'either'
    },

    // ============================================================
    // LEGACY PROFILE INFORMATION
    // ============================================================

    description: String,

    bio: String,

    portfolioUrl: String,

    // ============================================================
    // COLLABORATION
    // ============================================================

    availableForCollaboration: {
      type: Boolean,
      default: true
    },

    // ============================================================
    // LAST UPDATE
    // ============================================================

    updatedAt: String
  },
  {
    collection: 'studentprofiles'
  }
);

module.exports = mongoose.model(
  'StudentProfile',
  studentSchema
);