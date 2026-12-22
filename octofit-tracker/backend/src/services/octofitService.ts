import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

type InputRecord = Record<string, unknown>;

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

export async function createTeam(input: unknown) {
  if (!isInputRecord(input)) throw statusError(400, 'Team data is required');

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const mascot = typeof input.mascot === 'string' ? input.mascot.trim() : '';
  if (!name) throw statusError(400, 'Team name is required');
  if (!mascot) throw statusError(400, 'Team mascot is required');

  const members = input.members === undefined ? [] : input.members;
  if (!Array.isArray(members) || members.some((member) => !wellFormedObjectId(member))) {
    throw statusError(400, 'Team members must be valid user IDs');
  }
  const existingMembers = await User.find({ _id: { $in: members } }).select('_id').lean();
  if (existingMembers.length !== members.length) {
    throw statusError(404, 'One or more team members were not found');
  }

  return Team.create({ name, mascot, members });
}

export async function getLeaderboard() {
  const [teams, activities] = await Promise.all([Team.find().lean(), Activity.find().lean()]);
  const totals = new Map<string, number>();
  for (const activity of activities) {
    const teamId = activity.team.toString();
    totals.set(teamId, (totals.get(teamId) ?? 0) + activity.points);
  }

  return teams
    .map((team) => ({
      teamName: team.name,
      totalPoints: totals.get(team._id.toString()) ?? 0,
    }))
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const normalizedEmail = decodeURIComponent(userEmail).trim().toLowerCase();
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
  const preferredFocus = recentActivity
    ? activityFocus[recentActivity.type.toLowerCase()] ?? user.fitnessGoal.toLowerCase()
    : user.fitnessGoal.toLowerCase();

  const workouts = await Workout.find().lean();
  const matching = workouts.filter((workout) => workout.focus.toLowerCase() === preferredFocus);
  const ordered = [...matching, ...workouts.filter((workout) => workout.focus.toLowerCase() !== preferredFocus)];
  return ordered.map((workout) => ({
    ...workout,
    reason: recentActivity
      ? `Matches your recent ${recentActivity.type} activity and ${preferredFocus} goal`
      : `Matches your ${preferredFocus} fitness goal`,
  }));
}

export { User };
