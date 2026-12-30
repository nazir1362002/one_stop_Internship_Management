const { Schema, model } = require('mongoose');

const messageSchema = new Schema({
  conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
  sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  senderRole: { type: String, enum: ['student', 'recruiter'], required: true },
  senderName: { type: String, required: true }, // snapshot, so old messages keep the name shown at the time
  text: { type: String, required: true, maxlength: 1000 }
}, { timestamps: { createdAt: true, updatedAt: false } });

messageSchema.index({ conversation: 1, _id: 1 });

module.exports = model('Message', messageSchema);
