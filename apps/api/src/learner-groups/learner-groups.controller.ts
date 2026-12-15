import {
  Body,
  ConflictException,
  Delete,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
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
  isSessionEndDateAllowed,
  type LearnerGroup,
  type NewLearnerGroup,
  NewLearnerGroupSchema,
  type TrainerIdentity,
} from '@tandem/schemas';
import { z } from 'zod';
import { CurrentTrainer } from '../identity/decorators.js';
import { TrainersService } from '../trainers/trainers.service.js';
import { LearnerGroupsService } from './learner-groups.service.js';

/** The training is not one the current trainer teaches (A01). Same code as the import of a PDF. */
const TRAINING_NOT_TAUGHT = 'TRAINING_NOT_TAUGHT';

/**
 * The session ends before today or more than MAX_SESSION_MONTHS later: the group would be purged at
 * once, or kept for years.
 */
const END_DATE_OUT_OF_RANGE = 'END_DATE_OUT_OF_RANGE';

/** A competency code with the right prefix, but missing from the framework. */
const UNKNOWN_COMPETENCY = 'UNKNOWN_COMPETENCY';

/** The profile changed since the trainer read it: the front reloads it before trying again. */
const VERSION_CONFLICT = 'VERSION_CONFLICT';

/** A group stays in its training: another training is another group. */
const TRAINING_CHANGED = 'TRAINING_CHANGED';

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
    // Today in UTC, like the purge: in Belgium, before 1 or 2 a.m., still yesterday.
    if (!isSessionEndDateAllowed(body.endDate, new Date().toISOString().slice(0, 10))) {
      throw new UnprocessableEntityException(END_DATE_OUT_OF_RANGE, {
        errorCode: END_DATE_OUT_OF_RANGE,
      });
    }
    const result = await this.groups.create(trainer.trainerId, body);
    switch (result.status) {
      case 'UNKNOWN_COMPETENCY':
        throw new UnprocessableEntityException(UNKNOWN_COMPETENCY, {
          errorCode: UNKNOWN_COMPETENCY,
        });
      case 'CREATED':
        // A09: ids only, never a value of the profile.
        this.logger.log(
          `Learner group ${result.group.profile.groupId} created by trainer ${trainer.trainerId}`,
        );
        return result.group;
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
  async get(
    @Param('groupId', { schema: z.uuid() }) groupId: string,
    @CurrentTrainer() trainer: TrainerIdentity,
  ): Promise<LearnerGroup> {
    const group = await this.groups.getForTrainer(trainer.trainerId, groupId);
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
    const result = await this.groups.updateProfile(trainer.trainerId, groupId, body);
    switch (result.status) {
      case 'NOT_FOUND':
        throw new NotFoundException();
      case 'TRAINING_CHANGED':
        throw new UnprocessableEntityException(TRAINING_CHANGED, { errorCode: TRAINING_CHANGED });
      case 'VERSION_CONFLICT':
        throw new ConflictException(VERSION_CONFLICT, { errorCode: VERSION_CONFLICT });
      case 'UNKNOWN_COMPETENCY':
        throw new UnprocessableEntityException(UNKNOWN_COMPETENCY, {
          errorCode: UNKNOWN_COMPETENCY,
        });
      case 'UPDATED':
        // A09: ids and version only, never a value of the profile.
        this.logger.log(
          `Learner group ${groupId} updated to version ${result.group.profile.version} by trainer ${trainer.trainerId}`,
        );
        return result.group;
    }
  }

  /**
   * Deletes the group before the end-of-session purge (data minimisation). Another trainer's group
   * answers 404, as for `GET`; the session guard and the origin guard have run before.
   */
  @Delete(':groupId')
  @HttpCode(204)
  async delete(
    @Param('groupId', { schema: z.uuid() }) groupId: string,
    @CurrentTrainer() trainer: TrainerIdentity,
  ): Promise<void> {
    if (!(await this.groups.deleteForTrainer(trainer.trainerId, groupId))) {
      throw new NotFoundException();
    }
    // A09: ids only.
    this.logger.log(`Learner group ${groupId} deleted by trainer ${trainer.trainerId}`);
  }
}
