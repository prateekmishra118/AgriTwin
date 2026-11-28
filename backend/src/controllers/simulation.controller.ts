import type { Request, Response } from 'express';
import { sendSuccess } from '../utils/apiResponse';
import {
  applySimulation,
  createSimulation,
  getSimulation,
  getSimulationContext,
  listSimulations,
  runSimulation
} from '../services/simulationService';
import type { SimulationCreateInput } from '../validators/simulation.validators';

export async function create(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await createSimulation(req.body as SimulationCreateInput), 'Simulation created.', 201);
}

export async function list(req: Request, res: Response): Promise<void> {
  const { plotId } = req.query as { plotId?: string };
  sendSuccess(res, await listSimulations(plotId), 'Simulations retrieved.');
}

export async function context(req: Request, res: Response): Promise<void> {
  const { plotId } = req.query as unknown as { plotId: string };
  sendSuccess(res, await getSimulationContext(plotId), 'Simulation context retrieved.');
}

export async function detail(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await getSimulation(String(req.params.id)), 'Simulation retrieved.');
}

export async function run(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await runSimulation(String(req.params.id)), 'Simulation completed. The digital twin was not modified.');
}

export async function apply(req: Request, res: Response): Promise<void> {
  sendSuccess(res, await applySimulation(String(req.params.id)), 'Scenario applied to the digital twin.');
}
