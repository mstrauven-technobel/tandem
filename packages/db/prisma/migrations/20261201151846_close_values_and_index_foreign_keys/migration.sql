-- Added by hand to the generated migration (decided by the dev): SQLite cannot add a CHECK
-- constraint to an existing table, so trainer_methods is rebuilt, as Prisma itself does.
-- Only two states are valid: not excluded with a comfort level, or excluded without one;
-- an exclusion reason only when the method is excluded.
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_trainer_methods" (
    "trainer_id" TEXT NOT NULL,
    "method_code" TEXT NOT NULL,
    "comfort" TEXT,
    "excluded" BOOLEAN NOT NULL DEFAULT false,
    "exclusion_reason" TEXT,

    PRIMARY KEY ("trainer_id", "method_code"),
    CONSTRAINT "trainer_methods_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "trainers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trainer_methods_method_code_fkey" FOREIGN KEY ("method_code") REFERENCES "teaching_methods" ("code") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "trainer_methods_state_check" CHECK (
        (("excluded" = 0 AND "comfort" IS NOT NULL) OR ("excluded" = 1 AND "comfort" IS NULL))
        AND ("excluded" = 1 OR "exclusion_reason" IS NULL)
    )
);
INSERT INTO "new_trainer_methods" ("trainer_id", "method_code", "comfort", "excluded", "exclusion_reason")
SELECT "trainer_id", "method_code", "comfort", "excluded", "exclusion_reason" FROM "trainer_methods";
DROP TABLE "trainer_methods";
ALTER TABLE "new_trainer_methods" RENAME TO "trainer_methods";
PRAGMA foreign_keys=ON;

-- CreateIndex
CREATE INDEX "competency_prerequisites_prerequisite_code_idx" ON "competency_prerequisites"("prerequisite_code");

-- CreateIndex
CREATE INDEX "group_competency_levels_competency_code_idx" ON "group_competency_levels"("competency_code");

-- CreateIndex
CREATE INDEX "learner_groups_training_code_idx" ON "learner_groups"("training_code");

-- CreateIndex
CREATE INDEX "trainer_methods_method_code_idx" ON "trainer_methods"("method_code");

-- CreateIndex
CREATE INDEX "trainer_trainings_training_code_idx" ON "trainer_trainings"("training_code");
