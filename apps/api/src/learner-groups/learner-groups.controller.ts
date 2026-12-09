import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
  Put,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type GroupProfileUpdate,
  GroupProfileUpdateSchema,
  type LearnerGroup,
  type NewLearnerGroup,
  NewLearnerGroupSchema,
} from '@tandem/schemas';
import { z } from 'zod';
import { CurrentTrainer } from '../identity/decorators.js';
import type { TrainerIdentity } from '../identity/identity-provider.js';
import { TrainersService } from '../trainers/trainers.service.js';
import { LearnerGroupsService } from './learner-groups.service.js';

/** The training is not one the current trainer teaches (A01). Same code as the import of a PDF. */
const TRAINING_NOT_TAUGHT = 'TRAINING_NOT_TAUGHT';

/** A competency code with the right prefix, but missing from the framework. */
const UNKNOWN_COMPETENCY = 'UNKNOWN_COMPETENCY';

/** The profile changed since the trainer read it: the front reloads it before trying again. */
const VERSION_CONFLICT = 'VERSION_CONFLICT';

/** A group stays in its training: another training is another group. */
const TRAINING_CHANGED = 'TRAINING_CHANGED';

/**
 * Prisma's code for a foreign key that points to nothing. On these writes, only the competency can
 * be missing: the training is checked by `teaches()`, the trainer by the session guard on each
 * request (only a deletion in between would get here), and no trigger runs on these tables. To be
 * replaced by a read through the competencies module when it exists.
 */
const isForeignKeyViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2003';

/** Profiles are for their trainer only: never kept in the cache of a shared classroom PC. */
@Controller('learner-groups')
export class LearnerGroupsController {
  private readonly logger = new Logger(LearnerGroupsController.name);

  constructor(
    @Inject(LearnerGroupsService) private readonly groups: LearnerGroupsService,
    @Inject(TrainersService) private readonly trainers: TrainersService,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @Body({ schema: NewLearnerGroupSchema }) body: NewLearnerGroup,
    @CurrentTrainer() trainer: TrainerIdentity,
  ): Promise<LearnerGroup> {
    // A trainer only describes groups of the trainings they teach.
    if (!(await this.trainers.teaches(trainer.trainerId, body.description.trainingCode))) {
      throw new ForbiddenException(TRAINING_NOT_TAUGHT, { errorCode: TRAINING_NOT_TAUGHT });
    }
    try {
      const group = await this.groups.create(trainer.trainerId, body);
      // A09: ids only, never a value of the profile.
      this.logger.log(
        `Learner group ${group.profile.groupId} created by trainer ${trainer.trainerId}`,
      );
      return group;
    } catch (error) {
      // The schema checks the prefix of a code (DEV-…), the database that it exists.
      if (isForeignKeyViolation(error)) {
        throw new UnprocessableEntityException(UNKNOWN_COMPETENCY, {
          errorCode: UNKNOWN_COMPETENCY,
        });
      }
      throw error;
    }
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentTrainer() trainer: TrainerIdentity): Promise<LearnerGroup[]> {
    return this.groups.listForTrainer(trainer.trainerId);
  }

  /** Another trainer's group answers 404, like a group that does not exist: nothing is revealed. */
  @Get(':groupId')
  @Header('Cache-Control', 'no-store')
  async findOne(
    @Param('groupId', { schema: z.uuid() }) groupId: string,
    @CurrentTrainer() trainer: TrainerIdentity,
  ): Promise<LearnerGroup> {
    const group = await this.groups.findForTrainer(trainer.trainerId, groupId);
    if (!group) throw new NotFoundException();
    return group;
  }

  /**
   * The next version of the group's profile. Another trainer's group answers 404, as for `GET`;
   * the session guard, the origin guard and the Zod pipe have run before.
   */
  @Put(':groupId/profile')
  @Header('Cache-Control', 'no-store')
  async updateProfile(
    @Param('groupId', { schema: z.uuid() }) groupId: string,
    @Body({ schema: GroupProfileUpdateSchema }) body: GroupProfileUpdate,
    @CurrentTrainer() trainer: TrainerIdentity,
  ): Promise<LearnerGroup> {
    let result;
    try {
      result = await this.groups.updateProfile(trainer.trainerId, groupId, body);
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new UnprocessableEntityException(UNKNOWN_COMPETENCY, {
          errorCode: UNKNOWN_COMPETENCY,
        });
      }
      throw error;
    }
    switch (result.status) {
      case 'NOT_FOUND':
        throw new NotFoundException();
      case 'TRAINING_CHANGED':
        throw new UnprocessableEntityException(TRAINING_CHANGED, { errorCode: TRAINING_CHANGED });
      case 'VERSION_CONFLICT':
        throw new ConflictException(VERSION_CONFLICT, { errorCode: VERSION_CONFLICT });
      case 'UPDATED':
        // A09: ids and version only, never a value of the profile.
        this.logger.log(
          `Learner group ${groupId} updated to version ${result.group.profile.version} by trainer ${trainer.trainerId}`,
        );
        return result.group;
    }
  }
}
