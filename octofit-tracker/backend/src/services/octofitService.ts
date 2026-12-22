import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

type InputRecord = Record<string, unknown>;
let teamCreationQueue: Promise<unknown> = Promise.resolve();

function statusError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function isInputRecord(input: unknown): input is InputRecord {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

function wellFormedObjectId(value: unknown): value is string {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isInputRecord(input)) throw statusError(400, 'Activity data is required');

  const { userId, teamId, type, minutes } = input;
  if (!wellFormedObjectId(userId) || !wellFormedObjectId(teamId)) {
    throw statusError(400, 'A valid userId and teamId are required');
  }
  if (typeof type !== 'string' || type.trim().length === 0) {
    throw statusError(400, 'Activity type is required');
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 1) {
    throw statusError(400, 'Minutes must be a positive number');
  }

  const [user, team] = await Promise.all([
    User.findById(userId).lean(),
    Team.findById(teamId).lean(),
  ]);
  if (!user || !team) throw statusError(404, 'User or team was not found');

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

async function createTeamAndReconcileMembership(input: unknown) {
  if (!isInputRecord(input)) throw statusError(400, 'Team data is required');

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const mascot = typeof input.mascot === 'string' ? input.mascot.trim() : '';
  if (!name) throw statusError(400, 'Team name is required');
  if (!mascot) throw statusError(400, 'Team mascot is required');

  const members = input.members === undefined ? [] : input.members;
  if (!Array.isArray(members) || members.some((member) => !wellFormedObjectId(member))) {
    throw statusError(400, 'Team members must be valid user IDs');
  }
  const memberIds = [...new Set(members)];
  const existingMembers = await User.find({ _id: { $in: memberIds } }).select('_id team').lean();
  if (existingMembers.length !== memberIds.length) {
    throw statusError(404, 'One or more team members were not found');
  }

  const team = await Team.create({ name, mascot, members: [] });
  if (memberIds.length > 0) {
    await Team.updateMany(
      { _id: { $ne: team._id }, members: { $in: memberIds } },
      { $pull: { members: { $in: memberIds } } },
    );
    await Team.updateOne({ _id: team._id }, { $addToSet: { members: { $each: memberIds } } });
    await User.updateMany({ _id: { $in: memberIds } }, { $set: { team: team._id } });
  }

  return Team.findById(team._id).lean();
}

export function createTeam(input: unknown) {
  const operation = teamCreationQueue.then(() => createTeamAndReconcileMembership(input));
  teamCreationQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function getLeaderboard() {
  const [teams, activities] = await Promise.all([Team.find().lean(), Activity.find().lean()]);
  const teamNames = new Map<string, string>();
  for (const team of teams) {
    teamNames.set(team._id.toString(), team.name);
  }

  const totals = new Map<string, number>();
  for (const activity of activities) {
    const teamName = teamNames.get(activity.team.toString());
    if (teamName) totals.set(teamName, (totals.get(teamName) ?? 0) + activity.points);
  }

  const uniqueTeamNames = [...new Set(teams.map((team) => team.name))];
  return uniqueTeamNames
    .map((teamName) => ({
      teamName,
      totalPoints: totals.get(teamName) ?? 0,
    }))
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const normalizedEmail = userEmail.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).lean();
  if (!user) throw statusError(404, 'User was not found');

  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const activityFocus: Record<string, string> = {
    run: 'endurance',
    cycle: 'endurance',
    walk: 'mobility',
    strength: 'strength',
    yoga: 'mobility',
  };

  const activityDerivedFocus = recentActivity
    ? activityFocus[recentActivity.type.toLowerCase()]
    : undefined;
  
  const workouts = await Workout.find().lean();
  const recentFocus = recentActivity
    ? activityFocus[recentActivity.type.toLowerCase()]
    : undefined;
  const activityDerivedFocus = workouts.some((workout) => workout.focus.toLowerCase() === recentFocus)
    ? recentFocus
    : undefined;
  
  const preferredFocus = activityDerivedFocus ?? user.fitnessGoal.toLowerCase();

  const matching = workouts.filter((workout) => workout.focus.toLowerCase() === preferredFocus);
  const ordered = [...matching, ...workouts.filter((workout) => workout.focus.toLowerCase() !== preferredFocus)];
  return ordered.map((workout) => {
    const workoutFocus = workout.focus.toLowerCase();
    let reason: string;

    if (workoutFocus === preferredFocus && activityDerivedFocus) {
      reason = `Matches your recent ${recentActivity?.type} activity with a ${workout.focus.toLowerCase()} focus`;
    } else if (workoutFocus === preferredFocus) {
      reason = `Matches your ${preferredFocus} fitness goal`;
    } else if (recentActivity) {
      reason = `Alternative ${workout.focus.toLowerCase()} suggestion; it does not match your recent ${recentActivity.type} activity or ${preferredFocus} focus`;
    } else {
      reason = `Alternative ${workout.focus.toLowerCase()} suggestion; it does not match your ${preferredFocus} fitness goal`;
    }

    return { ...workout, reason };
  });
}

export { User };
