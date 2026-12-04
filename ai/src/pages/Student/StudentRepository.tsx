import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  GraduationCap,
  ArrowLeft,
  User,
  Check,
  Save
} from 'lucide-react';

import { useLanguage } from '../../i18n/LanguageContext';
import { useAuth } from '../../auth/AuthContext';

import {
  getStudents,
  saveStudentProfile,
  ResearchStudent
} from '../../services/researchApi';

export const StudentRepository: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [students, setStudents] =
    useState<ResearchStudent[]>([]);

  const [searchTerm, setSearchTerm] =
    useState('');

  const [isEditingMyProfile, setIsEditingMyProfile] =
  useState(
    searchParams.get('createProfile') === 'true'
  );

const [hasMyProfile, setHasMyProfile] =
  useState(false);

  const [saveSuccess, setSaveSuccess] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  // ============================================================
  // STUDENT PROFILE FORM
  // ============================================================

  const [studentName, setStudentName] =
    useState('');

  const [university, setUniversity] =
    useState('');

  const [studyLevel, setStudyLevel] =
    useState('');

  const [researchInterest, setResearchInterest] =
    useState('');

  const [skills, setSkills] =
    useState('');

  const [pastWorkExperience, setPastWorkExperience] =
    useState('');

  const [pastResearch, setPastResearch] =
    useState('');

  const [researchPreference, setResearchPreference] =
    useState<'free' | 'stipend' | ''>('');

  const [workEmail, setWorkEmail] =
    useState('');

  // ============================================================
  // LOAD STUDENTS FROM MONGODB
  // ============================================================

  const loadStudents = async () => {
    try {
      setLoading(true);

      const results = await getStudents({
        keywords: [],
        funding: 'either',
        specific: '',
        topic: '',
        keyword: '',
        researchTopic: ''
      });

      setStudents(results);
    } catch (error) {
      console.error(
        'Failed to load students:',
        error
      );

      setStudents([]);
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // LOAD CURRENT STUDENT PROFILE
  // ============================================================

  const loadMyProfile = async () => {
    if (!user) return;

    try {
      const response = await fetch(
        `http://localhost:5000/api/students/${user.userId}`
      );

      if (!response.ok) {
        return;
      }

      const profile = await response.json();

      if (!profile) {
  setHasMyProfile(false);
  return;
}

setHasMyProfile(true);

      // ----------------------------------------------------------
      // BASIC INFORMATION
      // ----------------------------------------------------------

      setStudentName(
        profile.name || ''
      );

      setUniversity(
        profile.university || ''
      );

      // ----------------------------------------------------------
      // STUDY LEVEL
      // ----------------------------------------------------------

      setStudyLevel(
        profile.studyLevel ||
        profile.degree ||
        ''
      );

      // ----------------------------------------------------------
      // RESEARCH INTEREST
      // ----------------------------------------------------------

      setResearchInterest(
        profile.researchInterest ||
        profile.researchInterests ||
        profile.researchArea ||
        ''
      );

      // ----------------------------------------------------------
      // SKILLS
      // ----------------------------------------------------------

      setSkills(
        Array.isArray(profile.skills)
          ? profile.skills.join(', ')
          : ''
      );

      // ----------------------------------------------------------
      // PAST WORK EXPERIENCE
      // ----------------------------------------------------------

      setPastWorkExperience(
        profile.pastWorkExperience || ''
      );

      // ----------------------------------------------------------
      // PAST RESEARCH
      // ----------------------------------------------------------

      setPastResearch(
        profile.pastResearch || ''
      );

      // ----------------------------------------------------------
      // RESEARCH PREFERENCE
      // ----------------------------------------------------------

      setResearchPreference(
        profile.researchPreference ||
        profile.fundingPreference ||
        ''
      );

      // ----------------------------------------------------------
      // PROFESSIONAL EMAIL
      // ----------------------------------------------------------

      setWorkEmail(
        profile.workEmail ||
        profile.email ||
        ''
      );

    } catch (error) {
      console.error(
        'Failed to load my student profile:',
        error
      );
    }
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    loadStudents();
    loadMyProfile();
  }, [user]);

  // ============================================================
  // SAVE STUDENT PROFILE TO MONGODB
  // ============================================================

  const handleSaveProfile = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    if (!user) return;

    try {
      setLoading(true);

      const cleanSkills =
        skills
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
const handleDeleteProfile = async () => {
  if (!user) return;

  const confirmed = window.confirm(
    'Are you sure you want to delete your research profile? This action cannot be undone.'
  );

  if (!confirmed) return;

  try {
    setLoading(true);

    const response = await fetch(
      `http://localhost:5000/api/students/${user.userId}`,
      {
        method: 'DELETE'
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);

      throw new Error(
        errorData?.message ||
        'Failed to delete research profile.'
      );
    }

    setHasMyProfile(false);

    setIsEditingMyProfile(false);

    setStudentName('');
    setUniversity('');
    setStudyLevel('');
    setResearchInterest('');
    setSkills('');
    setPastWorkExperience('');
    setPastResearch('');
    setResearchPreference('');
    setWorkEmail('');

    setSaveSuccess(false);

    await loadStudents();

    alert('Research profile deleted successfully.');

  } catch (error) {
    console.error(
      'Failed to delete student profile:',
      error
    );

    alert(
      error instanceof Error
        ? error.message
        : 'Failed to delete research profile.'
    );

  } finally {
    setLoading(false);
  }
};
      // ----------------------------------------------------------
      // NEW PROFILE FIELDS
      //
      // Legacy fields are also populated where appropriate so
      // existing researcher matching continues to work.
      // ----------------------------------------------------------

      const updatedProfile: ResearchStudent = {
        userId: user.userId,

        name: studentName.trim(),

        email: user.email,

        university:
          university.trim(),

        studyLevel:
          studyLevel.trim(),

        researchInterest:
          researchInterest.trim(),

        skills:
          cleanSkills,

        pastWorkExperience:
          pastWorkExperience.trim(),

        pastResearch:
          pastResearch.trim(),

        researchPreference:
          researchPreference,

        workEmail:
          workEmail.trim(),

        // --------------------------------------------------------
        // LEGACY COMPATIBILITY
        //
        // These keep the existing researcher/company matching
        // functionality working without changing that system.
        // --------------------------------------------------------

        degree:
          studyLevel.trim(),

        researchArea:
          researchInterest.trim(),

        researchInterests:
          researchInterest.trim(),

        fundingPreference:
          researchPreference || 'either',

        availableForCollaboration:
          true,

        updatedAt:
          new Date().toISOString()
      };

      await saveStudentProfile(
        updatedProfile
      );
      setHasMyProfile(true);

      setIsEditingMyProfile(false);

      setSaveSuccess(true);

      await loadStudents();

      setTimeout(() => {
        setSaveSuccess(false);
      }, 3000);

    } catch (error) {
      console.error(
        'Failed to save student profile:',
        error
      );

      alert(
        error instanceof Error
          ? error.message
          : 'Failed to save research profile.'
      );

    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // LOCAL SEARCH
  // ============================================================

  const filtered =
    students.filter((student) => {
      const term =
        searchTerm
          .trim()
          .toLowerCase();

      if (!term) return true;

      const searchableText = [
        student.name,
        student.university,
        student.studyLevel,
        student.degree,
        student.researchInterest,
        student.researchArea,
        student.researchTopic,
        student.researchInterests,
        student.pastWorkExperience,
        student.pastResearch,
        student.description,
        student.bio,
        student.workEmail,
        ...(student.skills || []),
        ...(student.researchKeywords || []),
        ...(student.researchNiches || [])
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(term);
    });

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">

      {/* ========================================================
          HEADER
      ======================================================== */}

      <div className="flex items-center justify-between pb-4 border-b border-[#DDE8DD]">

        <button
          type="button"
          onClick={() =>
            navigate(
              '/student-research/dashboard'
            )
          }
          className="flex items-center gap-1.5 text-sm font-bold text-[#5F6B63] hover:text-[#2E7D32]"
        >
          <ArrowLeft className="w-4 h-4" />

          <span>
            {t.back}
          </span>
        </button>

        <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2933]">
          📚 {t.studentRepository}
        </h1>

        <div className="flex items-center gap-2">

  {hasMyProfile && (
    <>
      <button
        type="button"
        onClick={() =>
          setIsEditingMyProfile(
            !isEditingMyProfile
          )
        }
        className="px-4 py-2 rounded-xl bg-[#2E7D32] hover:bg-[#1b4d1f] text-white font-bold text-xs shadow-sm flex items-center gap-1.5"
      >
        <User className="w-3.5 h-3.5" />

        <span>
          {isEditingMyProfile
            ? t.cancel
            : 'Edit Research Profile'}
        </span>
      </button>

      {!isEditingMyProfile && (
        <button
          type="button"
          onClick={handleDeleteProfile}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white font-bold text-xs shadow-sm"
        >
          Delete
        </button>
      )}
    </>
  )}

  {!hasMyProfile && !isEditingMyProfile && (
    <button
      type="button"
      onClick={() =>
        setIsEditingMyProfile(true)
      }
      className="px-4 py-2 rounded-xl bg-[#2E7D32] hover:bg-[#1b4d1f] text-white font-bold text-xs shadow-sm flex items-center gap-1.5"
    >
      <User className="w-3.5 h-3.5" />

      <span>
        {t.createResearchProfile}
      </span>
    </button>
  )}

</div>

      </div>

      {/* ========================================================
          SUCCESS MESSAGE
      ======================================================== */}

      {saveSuccess && (
        <div className="p-4 rounded-2xl bg-[#E8F5E9] border border-[#4CAF50] text-[#2E7D32] font-bold text-sm flex items-center gap-2">

          <Check className="w-5 h-5" />

          <span>
            Research profile saved successfully!
          </span>

        </div>
      )}

      {/* ========================================================
          CREATE / EDIT PROFILE
      ======================================================== */}

      {isEditingMyProfile && (
        <div className="glass-card rounded-3xl p-6 sm:p-8 border-2 border-[#4CAF50] bg-white space-y-4 shadow-xl">

          <h3 className="text-lg font-extrabold text-[#1F2933]">
            {t.createResearchProfile} / {t.editResearchProfile}
          </h3>

          <form
            onSubmit={handleSaveProfile}
            className="space-y-4"
          >

            {/* ==================================================
                STUDENT NAME + UNIVERSITY
            ================================================== */}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Student Name */}

              <div>
                <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
  Student Name <span className="text-red-500">*</span>
</label>

                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) =>
                    setStudentName(
                      e.target.value
                    )
                  }
                  placeholder="Enter your Full Name"
                  className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
                />
              </div>

              {/* University */}

              <div>
                <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                  University
                </label>

                <input
                  type="text"
                  value={university}
                  onChange={(e) =>
                    setUniversity(
                      e.target.value
                    )
                  }
                  placeholder="Enter your University Name"
                  className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
                />
              </div>

            </div>

            {/* ==================================================
                STUDY LEVEL + RESEARCH INTEREST
            ================================================== */}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Study Level */}

              <div>
                <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                  What are you studying?
                </label>

                <select
                  required
                  value={studyLevel}
                  onChange={(e) =>
                    setStudyLevel(
                      e.target.value
                    )
                  }
                  className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm bg-white focus:ring-2 focus:ring-[#2E7D32]"
                >

                  <option value="">
                    Select study level
                  </option>

                  <option value="Intermediate">
                    Intermediate
                  </option>

                  <option value="Bachelors">
                    Bachelors
                  </option>

                  <option value="Masters">
                    Masters
                  </option>

                  <option value="PHD">
                    PHD
                  </option>

                  <option value="Researcher">
                    Research Enthusiast
                  </option>

                </select>
              </div>

              {/* Research Interest */}

              <div>
                <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                  Research Interest
                  <span className="text-red-500">*</span>
                </label>

                <input
                  type="text"
                  required
                  value={researchInterest}
                  onChange={(e) =>
                    setResearchInterest(
                      e.target.value
                    )
                  }
                  placeholder="Type your Interest"
                  className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
                />

                <p className="text-[11px] text-[#5F6B63] mt-1">
                  Write the niche or area around which you want to do research.
                </p>
              </div>

            </div>

            {/* ==================================================
                SKILLS
            ================================================== */}

            <div>

              <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                Skills
                <span className="text-red-500">*</span>
              </label>

              <input
                type="text"
                required
                value={skills}
                onChange={(e) =>
                  setSkills(
                    e.target.value
                  )
                }
                placeholder="Type your skills"
                className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
              />

              <p className="text-[11px] text-[#5F6B63] mt-1">
                Separate your skills with commas.
              </p>

            </div>

            {/* ==================================================
                PAST WORK EXPERIENCE
            ================================================== */}

            <div>

              <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                Past Work Experience
              </label>

              <textarea
                rows={3}
                value={pastWorkExperience}
                onChange={(e) =>
                  setPastWorkExperience(
                    e.target.value
                  )
                }
                placeholder="Enter past work experience"
                className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
              />

            </div>

            {/* ==================================================
                PAST RESEARCH
            ================================================== */}

            <div>

              <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                Past Research
              </label>

              <textarea
                rows={3}
                value={pastResearch}
                onChange={(e) =>
                  setPastResearch(
                    e.target.value
                  )
                }
                placeholder="Enter past research"
                className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
              />

            </div>

            {/* ==================================================
                RESEARCH TYPE
            ================================================== */}

            <div>

              <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                What kind of research do you want to do?
                <span className="text-red-500">*</span>
              </label>

              <select
  required
  value={researchPreference}
  onChange={(e) =>
    setResearchPreference(
      e.target.value as
        | 'free'
        | 'stipend'
        | 'flexible'
        | ''
    )
  }
  className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm bg-white focus:ring-2 focus:ring-[#2E7D32]"
>
  <option value="">
    Select your preference
  </option>

  <option value="free">
    Free
  </option>

  <option value="stipend">
    Stipend
  </option>

  <option value="flexible">
    Flexible
  </option>
</select>

            </div>

            {/* ==================================================
                PROFESSIONAL EMAIL
            ================================================== */}

            <div>

              <label className="block text-xs font-bold text-[#1F2933] uppercase mb-1">
                Work Email
                <span className="text-red-500">*</span>
              </label>

              <input
                type="email"
                required
                value={workEmail}
                onChange={(e) =>
                  setWorkEmail(
                    e.target.value
                  )
                }
                placeholder="Enter your work email"
                className="w-full px-3.5 py-2.5 border border-[#DDE8DD] rounded-xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
              />

              {workEmail.trim() && (
                <a
                  href={`mailto:${workEmail.trim()}`}
                  className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-[#2E7D32] hover:underline"
                >
                  Email {workEmail.trim()}
                </a>
              )}

            </div>

            {/* ==================================================
                BUTTONS
            ================================================== */}

            <div className="flex justify-end gap-3 pt-2">

              <button
                type="button"
                onClick={() =>
                  setIsEditingMyProfile(false)
                }
                className="px-5 py-2 rounded-xl border border-[#DDE8DD] text-sm text-[#5F6B63]"
              >
                {t.cancel}
              </button>

              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2 rounded-xl bg-[#2E7D32] hover:bg-[#1b4d1f] disabled:opacity-60 text-white font-bold text-sm flex items-center gap-2 shadow-sm"
              >

                <Save className="w-4 h-4" />

                <span>
                  {loading
                    ? 'Saving...'
                    : t.save}
                </span>

              </button>

            </div>

          </form>

        </div>
      )}

      {/* ========================================================
          SEARCH
      ======================================================== */}

      <div className="flex flex-col sm:flex-row gap-3">

        <div className="relative flex-1">

          <Search className="w-4 h-4 text-[#5F6B63] absolute left-3.5 top-3.5" />

          <input
            type="text"
            value={searchTerm}
            onChange={(e) =>
              setSearchTerm(
                e.target.value
              )
            }
            placeholder="Search by researcher name, topic, project, university..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#DDE8DD] rounded-2xl text-sm focus:ring-2 focus:ring-[#2E7D32]"
          />

        </div>

      </div>

      {/* ========================================================
          RESULTS
      ======================================================== */}

      {loading && students.length === 0 ? (

        <div className="text-center py-10 text-sm font-semibold text-[#5F6B63]">
          Loading researchers...
        </div>

      ) : filtered.length === 0 ? (

        <div className="text-center py-10 text-sm text-[#5F6B63]">
          No researchers found.
        </div>

      ) : (

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          {filtered.map((student) => (

            <div
              key={student.userId}
              className="glass-card rounded-3xl p-6 border border-[#DDE8DD] hover:border-[#4CAF50] bg-white shadow-sm space-y-4 transition-all"
            >

              {/* Header */}

              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#DDE8DD]">

                <div className="space-y-1">

                  <h3 className="text-lg font-bold text-[#1F2933]">
                    {student.name || 'Researcher'}
                  </h3>

                  {student.university && (
                    <p className="text-xs text-[#5F6B63] flex items-center gap-1">

                      <GraduationCap className="w-3.5 h-3.5 text-[#2E7D32]" />

                      <span>
                        {student.university}
                      </span>

                    </p>
                  )}

                  {student.studyLevel && (
                    <p className="text-xs text-[#5F6B63]">
                      <span className="font-bold text-[#1F2933]">
                        Study Level:{' '}
                      </span>

                      {student.studyLevel}
                    </p>
                  )}

                </div>

              </div>

              {/* Research Information */}

              <div className="space-y-2 text-xs">

                {student.researchInterest && (
                  <div>

                    <span className="font-bold text-[#1F2933]">
                      Research Interest:{' '}
                    </span>

                    <span className="text-[#5F6B63]">
                      {student.researchInterest}
                    </span>

                  </div>
                )}

                {student.researchTopic && (
                  <div>

                    <span className="font-bold text-[#1F2933]">
                      Research Topic:{' '}
                    </span>

                    <span className="text-[#5F6B63]">
                      {student.researchTopic}
                    </span>

                  </div>
                )}

                {student.pastWorkExperience && (
                  <div>

                    <span className="font-bold text-[#1F2933]">
                      Past Work Experience:{' '}
                    </span>

                    <span className="text-[#5F6B63]">
                      {student.pastWorkExperience}
                    </span>

                  </div>
                )}

                {student.pastResearch && (
                  <div>

                    <span className="font-bold text-[#1F2933]">
                      Past Research:{' '}
                    </span>

                    <span className="text-[#5F6B63]">
                      {student.pastResearch}
                    </span>

                  </div>
                )}

              </div>

              {/* Skills */}

              {student.skills?.length ? (

                <div className="pt-2 flex flex-wrap gap-1.5 border-t border-[#DDE8DD]">

                  {student.skills.map(
                    (skill, index) => (

                      <span
                        key={`skill-${index}`}
                        className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F8FAF7] border border-[#DDE8DD] text-[#1F2933] font-medium"
                      >
                        {skill}
                      </span>

                    )
                  )}

                </div>

              ) : null}

              {/* Professional Email */}

              {student.workEmail && (
                <div className="pt-2 border-t border-[#DDE8DD]">

                  <a
                    href={`mailto:${student.workEmail}`}
                    className="text-xs font-semibold text-[#2E7D32] hover:underline"
                  >
                    {student.workEmail}
                  </a>

                </div>
              )}

            </div>

          ))}

        </div>

      )}

    </div>
  );
};