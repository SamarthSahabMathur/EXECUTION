import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { AppStateModel } from './models/AppStateModel';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    status: dbUp ? 'ok' : 'degraded',
    db: dbUp ? 'up' : 'down',
    uptime: Math.floor(process.uptime()),
  });
});

// Connect to MongoDB
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/gym-notebook';
mongoose.connect(MONGO_URI)
  .then(() => console.log('MongoDB Connected to Atlas/Local'))
  .catch(err => console.error('MongoDB Connection Error:', err));

// SYNC ROUTES
app.post('/api/sync/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const clientState = req.body;

    // Use deviceId as the unique identifier for upserting
    const updatedState = await AppStateModel.findOneAndUpdate(
      { deviceId },
      { ...clientState, lastSynced: new Date() },
      { new: true, upsert: true }
    );

    res.json({ success: true, message: 'Synced successfully', lastSynced: updatedState.lastSynced });
  } catch (error) {
    console.error('Sync Error:', error);
    res.status(500).json({ success: false, error: 'Server error during sync' });
  }
});

app.get('/api/sync/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const state = await AppStateModel.findOne({ deviceId });
    if (!state) return res.status(404).json({ success: false, message: 'No state found' });
    
    res.json({ success: true, state });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error fetching state' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
