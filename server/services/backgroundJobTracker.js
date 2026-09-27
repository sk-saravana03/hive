// Lightweight Background Operation Tracker

const crypto = require('crypto');

class BackgroundJobTracker {
  constructor(maxHistory = 100) {
    this.maxHistory = maxHistory;
    this.jobs = [];
    this.activeJobs = new Map();
  }

  startJob(jobName, metadata = {}) {
    const jobId = `job_${crypto.randomBytes(6).toString('hex')}`;
    const jobRecord = {
      jobId,
      jobName,
      status: 'running',
      startedAt: new Date(),
      completedAt: null,
      durationMs: null,
      metadata: { ...metadata },
      error: null
    };

    this.activeJobs.set(jobId, jobRecord);
    return jobId;
  }

  completeJob(jobId, resultMeta = {}) {
    const jobRecord = this.activeJobs.get(jobId);
    if (!jobRecord) return null;

    jobRecord.status = 'completed';
    jobRecord.completedAt = new Date();
    jobRecord.durationMs = jobRecord.completedAt.getTime() - jobRecord.startedAt.getTime();
    if (resultMeta) {
      jobRecord.metadata = { ...jobRecord.metadata, ...resultMeta };
    }

    this.activeJobs.delete(jobId);
    this._addToHistory(jobRecord);
    return jobRecord;
  }

  failJob(jobId, error) {
    const jobRecord = this.activeJobs.get(jobId);
    if (!jobRecord) return null;

    jobRecord.status = 'failed';
    jobRecord.completedAt = new Date();
    jobRecord.durationMs = jobRecord.completedAt.getTime() - jobRecord.startedAt.getTime();
    jobRecord.error = error?.message || String(error);

    this.activeJobs.delete(jobId);
    this._addToHistory(jobRecord);
    return jobRecord;
  }

  _addToHistory(record) {
    this.jobs.unshift(record);
    if (this.jobs.length > this.maxHistory) {
      this.jobs.pop();
    }
  }

  getRecentJobs(limit = 20) {
    const safeLimit = Math.min(parseInt(limit) || 20, this.maxHistory);
    return this.jobs.slice(0, safeLimit);
  }

  getActiveJobs() {
    return Array.from(this.activeJobs.values());
  }

  getStats() {
    const completed = this.jobs.filter(j => j.status === 'completed').length;
    const failed = this.jobs.filter(j => j.status === 'failed').length;
    const active = this.activeJobs.size;
    const total = completed + failed + active;

    const durations = this.jobs
      .filter(j => j.durationMs !== null)
      .map(j => j.durationMs);

    const avgDuration = durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 0;

    return {
      total,
      active,
      completed,
      failed,
      avgDurationMs: avgDuration
    };
  }

  clear() {
    this.jobs = [];
    this.activeJobs.clear();
  }
}

const backgroundJobTracker = new BackgroundJobTracker();

module.exports = backgroundJobTracker;

