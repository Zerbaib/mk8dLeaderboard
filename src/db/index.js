// The database, one file per subject (same functions as before for the rest of the code)
const { TRACK_BY_ID } = require('../game/tracks');
const { db, DB_PATH, addColumn } = require('./connection');
const { parseTime, formatTime, parseSplits, readSplits } = require('./time');
const submissions = require('./submissions');
const leaderboards = require('./leaderboards');
const accounts = require('./accounts');
const roles = require('./roles');
const { adminStats } = require('./admin');
const { activityFeed, latestRecords, activityCounts } = require('./activity');

const { checkpoint, createSession, getSession, touchSession, deleteSession, accountPlayer, accountInfo, setupAccount, renameAccount, setAccountCountry, deleteAccount, RENAME_COOLDOWN_DAYS, setSubmissionCombo } = accounts;
const { createSubmission, getSubmission, setSubmissionDiscord, unsentSubmissions, rankingChange, TOP, purgeRejected, purgeUnverified, issueCode, verifySubmission, peekVerify, isImported, claimError, linkPlayer, setDiscordMessage, approveSubmission, rejectSubmission } = submissions;
const { inGame, trackLeaderboard, recordHistory, shareInfo, timeInfo, comboStats, worldRecords, playerRanking, countryRanking, regionRanking, playerProfile, searchPlayers, stats, recentRecords } = leaderboards;
const { roleHolders, kvGet, kvSet, addManualRole, removeManualRole, listManualRoles, perksOf, setPerk, setPerkHolders, wantsDm, setDm } = roles;

module.exports = {
  db, DB_PATH, addColumn, inGame, checkpoint, parseTime, formatTime, parseSplits, readSplits, TRACK_BY_ID,
  createSubmission, setSubmissionCombo, getSubmission, setSubmissionDiscord, unsentSubmissions, rankingChange, TOP, purgeRejected, purgeUnverified, issueCode, verifySubmission, peekVerify, isImported, claimError, linkPlayer, setDiscordMessage, approveSubmission, rejectSubmission,
  trackLeaderboard, recordHistory, shareInfo, timeInfo, comboStats, worldRecords, playerRanking, countryRanking, regionRanking, playerProfile, searchPlayers,
  stats, recentRecords, activityFeed, latestRecords, activityCounts,
  createSession, getSession, touchSession, deleteSession, adminStats, roleHolders, kvGet, kvSet, addManualRole, removeManualRole, listManualRoles, perksOf, setPerk, setPerkHolders, wantsDm, setDm, accountPlayer, accountInfo, setupAccount, renameAccount, setAccountCountry, deleteAccount,
  RENAME_COOLDOWN_DAYS,
};

