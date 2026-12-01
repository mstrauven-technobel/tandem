-- CreateTable
CREATE TABLE "trainings" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "competencies" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "training_code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "level_descriptions" JSONB NOT NULL,
    CONSTRAINT "competencies_training_code_fkey" FOREIGN KEY ("training_code") REFERENCES "trainings" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "competency_prerequisites" (
    "competency_code" TEXT NOT NULL,
    "prerequisite_code" TEXT NOT NULL,

    PRIMARY KEY ("competency_code", "prerequisite_code"),
    CONSTRAINT "competency_prerequisites_competency_code_fkey" FOREIGN KEY ("competency_code") REFERENCES "competencies" ("code") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "competency_prerequisites_prerequisite_code_fkey" FOREIGN KEY ("prerequisite_code") REFERENCES "competencies" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trainers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "display_name" TEXT NOT NULL,
    "max_theory_block_min" INTEGER NOT NULL,
    "day_length_min" INTEGER NOT NULL,
    "break_every_min" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "trainer_trainings" (
    "trainer_id" TEXT NOT NULL,
    "training_code" TEXT NOT NULL,

    PRIMARY KEY ("trainer_id", "training_code"),
    CONSTRAINT "trainer_trainings_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trainer_trainings_training_code_fkey" FOREIGN KEY ("training_code") REFERENCES "trainings" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "teaching_methods" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "trainer_methods" (
    "trainer_id" TEXT NOT NULL,
    "method_code" TEXT NOT NULL,
    "comfort" TEXT,
    "excluded" BOOLEAN NOT NULL DEFAULT false,
    "exclusion_reason" TEXT,

    PRIMARY KEY ("trainer_id", "method_code"),
    CONSTRAINT "trainer_methods_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trainer_methods_method_code_fkey" FOREIGN KEY ("method_code") REFERENCES "teaching_methods" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "learner_groups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "training_code" TEXT NOT NULL,
    "trainer_id" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "participation" TEXT NOT NULL,
    "backgrounds" JSONB NOT NULL,
    "experience" JSONB NOT NULL,
    "soft_skills" JSONB NOT NULL,
    "sources" JSONB NOT NULL,
    "preset_id" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "end_date" DATETIME NOT NULL,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "learner_groups_training_code_fkey" FOREIGN KEY ("training_code") REFERENCES "trainings" ("code") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "learner_groups_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "group_competency_levels" (
    "group_id" TEXT NOT NULL,
    "competency_code" TEXT NOT NULL,
    "level_0" INTEGER NOT NULL,
    "level_1" INTEGER NOT NULL,
    "level_2" INTEGER NOT NULL,
    "level_3" INTEGER NOT NULL,
    "unknown" INTEGER NOT NULL,

    PRIMARY KEY ("group_id", "competency_code"),
    CONSTRAINT "group_competency_levels_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "learner_groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "group_competency_levels_competency_code_fkey" FOREIGN KEY ("competency_code") REFERENCES "competencies" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "competencies_training_code_idx" ON "competencies"("training_code");

-- CreateIndex
CREATE INDEX "learner_groups_trainer_id_idx" ON "learner_groups"("trainer_id");
