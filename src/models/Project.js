import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    status: { type: String, enum: ['planning', 'active', 'completed', 'archived'], default: 'active', index: true },
    repoFullName: { type: String, default: '' },
    color: { type: String, default: '#3B82F6' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const Project = mongoose.model('Project', projectSchema);
