import { describe, expect, it } from 'vitest';
import {
  GroupPersonaSchema,
  GroupProfileSchema,
  NewLearnerGroupSchema,
  toGroupPromptContext,
  type GroupPersona,
  type GroupProfile,
} from './group-profile.js';

// 12 learners: every total (sectors, ranges, levels of each competency) adds up to 12.
const validProfile = (): GroupProfile => ({
  groupId: '3f1c2a9e-6b7d-4e1a-9c2b-8d5e4f3a2b1c',
  trainingCode: 'DEV',
  size: 12,
  backgrounds: [
    { sector: 'ACCOUNTING_FINANCE', count: 5 },
    { sector: 'COMMERCE_SALES', count: 2 },
    { sector: 'OTHER', count: 5 },
  ],
  experience: [
    { range: '3-5', count: 4 },
    { range: '6-10', count: 8 },
  ],
  competencies: [{ code: 'DEV-LOOPS', levels: { '0': 6, '1': 3, '2': 1, '3': 0, unknown: 2 } }],
  softSkills: [{ code: 'TEAMWORK', count: 7 }],
  participation: 'LOW',
  sources: ['TRAINER'],
  version: 1,
  updatedAt: '2026-12-01T10:00:00Z',
});

const issuesOf = (input: unknown) =>
  GroupProfileSchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.')) ?? [];

describe('GroupProfileSchema', () => {
  it('accepts a valid group profile', () => {
    expect(GroupProfileSchema.safeParse(validProfile()).success).toBe(true);
  });

  describe('group size', () => {
    it('accepts a group of exactly 5 learners', () => {
      const profile: GroupProfile = {
        ...validProfile(),
        size: 5,
        backgrounds: [{ sector: 'IT', count: 5 }],
        experience: [{ range: '0-2', count: 5 }],
        competencies: [
          { code: 'DEV-LOOPS', levels: { '0': 5, '1': 0, '2': 0, '3': 0, unknown: 0 } },
        ],
        softSkills: [],
      };

      expect(issuesOf(profile)).toEqual([]);
    });

    it('rejects a group of more than 50 learners, a typing error', () => {
      const profile: GroupProfile = {
        ...validProfile(),
        size: 51,
        backgrounds: [{ sector: 'IT', count: 51 }],
        experience: [{ range: '0-2', count: 51 }],
        competencies: [
          { code: 'DEV-LOOPS', levels: { '0': 51, '1': 0, '2': 0, '3': 0, unknown: 0 } },
        ],
        softSkills: [],
      };

      expect(issuesOf(profile)).toEqual(['size']);
    });

    it('rejects a group of 4 learners, whose profile would describe individuals', () => {
      const profile: GroupProfile = {
        ...validProfile(),
        size: 4,
        backgrounds: [{ sector: 'IT', count: 4 }],
        experience: [{ range: '0-2', count: 4 }],
        competencies: [
          { code: 'DEV-LOOPS', levels: { '0': 4, '1': 0, '2': 0, '3': 0, unknown: 0 } },
        ],
        softSkills: [],
      };

      expect(issuesOf(profile)).toEqual(['size']);
    });
  });

  describe('minority threshold', () => {
    it('accepts a sector of exactly 2 learners', () => {
      expect(issuesOf(validProfile())).toEqual([]);
    });

    it('rejects a sector of 1 learner, who could be recognized', () => {
      const profile = validProfile();
      profile.backgrounds = [
        { sector: 'ACCOUNTING_FINANCE', count: 5 },
        { sector: 'HEALTH_CARE', count: 1 },
        { sector: 'OTHER', count: 6 },
      ];

      expect(issuesOf(profile)).toEqual(['backgrounds.1.count']);
    });

    it('accepts a single learner counted in OTHER', () => {
      const profile = validProfile();
      profile.backgrounds = [
        { sector: 'ACCOUNTING_FINANCE', count: 11 },
        { sector: 'OTHER', count: 1 },
      ];

      expect(issuesOf(profile)).toEqual([]);
    });

    it('rejects a soft skill declared by 1 learner', () => {
      expect(
        issuesOf({ ...validProfile(), softSkills: [{ code: 'LEADERSHIP', count: 1 }] }),
      ).toEqual(['softSkills.0.count']);
    });

    it('accepts a competency level of 1 learner: levels are the spread of the group', () => {
      const profile = validProfile();
      profile.competencies = [
        { code: 'DEV-LOOPS', levels: { '0': 1, '1': 9, '2': 1, '3': 1, unknown: 0 } },
      ];

      expect(issuesOf(profile)).toEqual([]);
    });
  });

  describe('totals', () => {
    it('rejects sector counts and levels that do not add up to the group size', () => {
      expect(
        issuesOf({ ...validProfile(), size: 13, experience: [{ range: '3-5', count: 13 }] }),
      ).toEqual(['backgrounds', 'competencies.0.levels']);
    });

    it('rejects experience counts that do not add up to the group size', () => {
      expect(issuesOf({ ...validProfile(), experience: [{ range: '3-5', count: 11 }] })).toEqual([
        'experience',
      ]);
    });

    it('rejects competency levels that do not add up to the group size, unknown included', () => {
      const profile = validProfile();
      profile.competencies = [
        { code: 'DEV-LOOPS', levels: { '0': 6, '1': 3, '2': 1, '3': 0, unknown: 1 } },
      ];

      expect(issuesOf(profile)).toEqual(['competencies.0.levels']);
    });

    it('rejects a soft skill declared by more learners than the group has', () => {
      expect(
        issuesOf({ ...validProfile(), softSkills: [{ code: 'TEAMWORK', count: 13 }] }),
      ).toEqual(['softSkills.0.count']);
    });
  });

  describe('competencies', () => {
    it('rejects a profile without any competency', () => {
      expect(issuesOf({ ...validProfile(), competencies: [] })).toEqual(['competencies']);
    });

    it('rejects a competency of another training', () => {
      const profile = validProfile();
      profile.competencies = [
        { code: 'NET-VLAN', levels: { '0': 6, '1': 3, '2': 1, '3': 0, unknown: 2 } },
      ];

      expect(issuesOf(profile)).toEqual(['competencies.0.code']);
    });
  });

  describe('closed values', () => {
    it('rejects an unknown sector', () => {
      const profile = validProfile();
      profile.backgrounds[2] = { sector: 'MILITARY', count: 5 } as never;

      expect(issuesOf(profile)).toEqual(['backgrounds.2.sector']);
    });

    it('rejects an exact experience instead of a range', () => {
      const profile = validProfile();
      profile.experience[0] = { range: '8', count: 4 } as never;

      expect(issuesOf(profile)).toEqual(['experience.0.range']);
    });

    it('rejects the old overlapping range "10+"', () => {
      const profile = validProfile();
      profile.experience[1] = { range: '10+', count: 8 } as never;

      expect(issuesOf(profile)).toEqual(['experience.1.range']);
    });

    it('rejects an unknown soft skill', () => {
      expect(issuesOf({ ...validProfile(), softSkills: [{ code: 'CHARISMA', count: 3 }] })).toEqual(
        ['softSkills.0.code'],
      );
    });

    it('rejects an unknown participation level', () => {
      expect(issuesOf({ ...validProfile(), participation: 'NONE' })).toEqual(['participation']);
    });

    it('rejects a free-text note, which could name a learner', () => {
      expect(issuesOf({ ...validProfile(), note: 'Julie, ex-comptable, dyslexique' })).toEqual([
        '',
      ]);
    });

    it('rejects the CV as a source (ADR-0003)', () => {
      expect(issuesOf({ ...validProfile(), sources: ['CV'] })).toEqual(['sources.0']);
    });
  });

  describe('duplicates', () => {
    it('rejects a sector listed twice', () => {
      const profile = validProfile();
      profile.backgrounds = [
        { sector: 'OTHER', count: 6 },
        { sector: 'OTHER', count: 6 },
      ];

      expect(issuesOf(profile)).toEqual(['backgrounds']);
    });

    it('rejects a range listed twice', () => {
      const profile = validProfile();
      profile.experience = [
        { range: '3-5', count: 6 },
        { range: '3-5', count: 6 },
      ];

      expect(issuesOf(profile)).toEqual(['experience']);
    });

    it('rejects a source listed twice', () => {
      expect(issuesOf({ ...validProfile(), sources: ['TRAINER', 'TRAINER'] })).toEqual(['sources']);
    });
  });

  it('rejects a group id typed by a user: ids are generated by the server', () => {
    expect(issuesOf({ ...validProfile(), groupId: 'dev-mars-julie-dupont' })).toEqual(['groupId']);
  });

  it('rejects a version below 1', () => {
    expect(issuesOf({ ...validProfile(), version: 0 })).toEqual(['version']);
  });
});

describe('toGroupPromptContext', () => {
  it('keeps only the description of the group: no id, no source, no version', () => {
    expect(Object.keys(toGroupPromptContext(validProfile())).sort()).toEqual([
      'backgrounds',
      'competencies',
      'experience',
      'participation',
      'size',
      'softSkills',
      'trainingCode',
    ]);
  });
});

describe('GroupPersonaSchema', () => {
  const validPersona = (): GroupPersona => ({
    id: 'career-change',
    name: 'Reconversion',
    summary: 'Une expérience professionnelle, mais pas les compétences de la formation.',
    experience: [
      { range: '3-5', share: 30 },
      { range: '11+', share: 70 },
    ],
    backgrounds: [],
    levels: {
      target: { '0': 70, '1': 30, '2': 0, '3': 0 },
      prerequisites: { '0': 40, '1': 40, '2': 20, '3': 0 },
    },
  });

  const personaIssuesOf = (input: unknown) =>
    GroupPersonaSchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.')) ?? [];

  it('accepts a persona without sectors: the trainer enters them', () => {
    expect(GroupPersonaSchema.safeParse(validPersona()).success).toBe(true);
  });

  it('rejects spreads whose shares do not add up to 100', () => {
    const persona = validPersona();
    persona.experience[0]!.share = 20;
    persona.backgrounds = [{ sector: 'IT', share: 60 }];
    persona.levels.prerequisites['3'] = 10;

    expect(personaIssuesOf(persona)).toEqual(['experience', 'backgrounds', 'levels.prerequisites']);
  });

  it('rejects a duplicate range or sector', () => {
    const persona = validPersona();
    persona.experience = [
      { range: '3-5', share: 50 },
      { range: '3-5', share: 50 },
    ];
    persona.backgrounds = [
      { sector: 'IT', share: 50 },
      { sector: 'IT', share: 50 },
    ];

    expect(personaIssuesOf(persona)).toEqual(['experience', 'backgrounds']);
  });

  it('rejects an empty share in a list and an unknown level', () => {
    const persona = {
      ...validPersona(),
      backgrounds: [
        { sector: 'IT', share: 0 },
        { sector: 'OTHER', share: 100 },
      ],
    };
    const withUnknown = {
      ...validPersona(),
      levels: {
        ...validPersona().levels,
        target: { '0': 70, '1': 30, '2': 0, '3': 0, unknown: 0 },
      },
    };

    expect(personaIssuesOf(persona)).toEqual(['backgrounds.0.share']);
    expect(personaIssuesOf(withUnknown)).toEqual(['levels.target']);
  });

  it('rejects what belongs to a group: training, size, competencies, participation, soft skills', () => {
    const { trainingCode, size, competencies, participation, softSkills } = validProfile();
    const persona = {
      ...validPersona(),
      trainingCode,
      size,
      competencies,
      participation,
      softSkills,
    };
    const issues = GroupPersonaSchema.safeParse(persona).error?.issues ?? [];

    expect(issues.map((issue) => [issue.code, issue.path.join('.')])).toEqual([
      ['unrecognized_keys', ''],
    ]);
  });
});

describe('NewLearnerGroupSchema', () => {
  const validNewGroup = () => ({
    description: toGroupPromptContext(validProfile()),
    endDate: '2027-03-31',
  });

  it('accepts a description and an end date', () => {
    expect(NewLearnerGroupSchema.safeParse(validNewGroup()).success).toBe(true);
  });

  it('rejects an end date with a time or an impossible day', () => {
    for (const endDate of ['2027-03-31T00:00:00Z', '2027-02-30', '31/03/2027']) {
      expect(NewLearnerGroupSchema.safeParse({ ...validNewGroup(), endDate }).success).toBe(false);
    }
  });

  it('rejects a persona id: the persona prefills the form, it is not saved (ADR-0003)', () => {
    expect(
      NewLearnerGroupSchema.safeParse({ ...validNewGroup(), presetId: 'upskilling' }).success,
    ).toBe(false);
  });

  it('rejects what the server sets: id, version and sources', () => {
    const { groupId, version, sources } = validProfile();
    const description = { ...validNewGroup().description, groupId, version, sources };

    expect(NewLearnerGroupSchema.safeParse({ ...validNewGroup(), description }).success).toBe(
      false,
    );
  });
});
