import { Router } from 'express';
import healthRoutes from './health.routes';
import { farmRouter, plotRouter, twinRouter } from './farm.routes';
import sensorRoutes from './sensor.routes';
import cropRoutes from './crop.routes';
import irrigationRoutes from './irrigation.routes';
import weatherRoutes from './weather.routes';
import alertRoutes from './alert.routes';
import analyticsRoutes from './analytics.routes';
import simulationRoutes from './simulation.routes';
import simulatorRoutes from './simulator.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/farm', farmRouter);
router.use('/plots', plotRouter);
router.use('/digital-twin', twinRouter);
router.use('/sensors', sensorRoutes);
router.use('/crops', cropRoutes);
router.use('/irrigation', irrigationRoutes);
router.use('/weather', weatherRoutes);
router.use('/alerts', alertRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/simulations', simulationRoutes);
router.use('/simulator', simulatorRoutes);

export default router;
