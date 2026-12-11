// The database, one file per subject (same functions as before for the rest of the code)
const { TRACK_BY_ID } = require('../game/tracks');
const { db, DB_PATH } = require('./connection');
const { parseTime, formatTime } = require('./time');
const submissions = require('./submissions');
const leaderboards = require('./leaderboards');
const accounts = require('./accounts');
const roles = require('./roles');
const { adminStats } = require('./admin');

const { checkpoint, createSession, getSession, touchSession, deleteSession, accountPlayer, accountInfo, setupAccount, renameAccount, setAccountCountry, deleteAccount, RENAME_COOLDOWN_DAYS, setSubmissionCombo } = accounts;
const { createSubmission, getSubmission, setSubmissionDiscord, unsentSubmissions, rankingChange, TOP, purgeRejected, purgeUnverified, issueCode, verifySubmission, peekVerify, isImported, claimError, linkPlayer, setDiscordMessage, approveSubmission, rejectSubmission } = submissions;
const { trackLeaderboard, recordHistory, shareInfo, worldRecords, playerRanking, countryRanking, regionRanking, playerProfile, searchPlayers, stats, recentRecords } = leaderboards;
const { roleHolders, kvGet, kvSet, addManualRole, removeManualRole, listManualRoles, perksOf, setPerk, setPerkHolders } = roles;

module.exports = {
  db, DB_PATH, checkpoint, parseTime, formatTime, TRACK_BY_ID,
  createSubmission, setSubmissionCombo, getSubmission, setSubmissionDiscord, unsentSubmissions, rankingChange, TOP, purgeRejected, purgeUnverified, issueCode, verifySubmission, peekVerify, isImported, claimError, linkPlayer, setDiscordMessage, approveSubmission, rejectSubmission,
  trackLeaderboard, recordHistory, shareInfo, worldRecords, playerRanking, countryRanking, regionRanking, playerProfile, searchPlayers,
  stats, recentRecords,
  createSession, getSession, touchSession, deleteSession, adminStats, roleHolders, kvGet, kvSet, addManualRole, removeManualRole, listManualRoles, perksOf, setPerk, setPerkHolders, accountPlayer, accountInfo, setupAccount, renameAccount, setAccountCountry, deleteAccount,
  RENAME_COOLDOWN_DAYS,
};

