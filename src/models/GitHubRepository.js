import mongoose from 'mongoose';

const githubRepositorySchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    owner: { type: String, required: true, trim: true },
    repo: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    url: { type: String, required: true },
    stars: { type: Number, default: 0 },
    forks: { type: Number, default: 0 },
    openIssuesCount: { type: Number, default: 0 },
    language: { type: String, default: 'Unknown' },
    defaultBranch: { type: String, default: 'main' },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

githubRepositorySchema.index({ workspaceId: 1, fullName: 1 }, { unique: true });

export const GitHubRepository = mongoose.model('GitHubRepository', githubRepositorySchema);
