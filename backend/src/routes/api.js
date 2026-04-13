const express = require('express');
const router = express.Router();
const controller = require('../controllers/apiController');
router.get('/', (req, res) => {
    res.send("API working ✅");
});

router.post('/user/setup', controller.setupUser);
router.post('/user/reset', controller.resetUser);
router.get('/workout/today', controller.getTodayWorkout);
router.post('/workout/log', controller.logWorkout);
router.get('/workout/next-week', controller.getNextWeekProgression);
router.get('/progress', controller.getProgress);

module.exports = router;
