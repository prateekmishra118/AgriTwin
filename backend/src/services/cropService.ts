import { twinEngine } from '../digitalTwin/engineInstance';
import { guard, MODEL_DISCLAIMER } from './engineAccess';

export async function listCrops() {
  return guard(() => {
    const snap = twinEngine.getSnapshot();
    const now = new Date(snap.simTime).getTime();
    const crops = snap.plots
      .filter((p) => p.crop !== null)
      .map((p) => {
        const crop = p.crop as NonNullable<typeof p.crop>;
        const harvest = new Date(crop.expectedHarvestDate).getTime();
        return {
          cropId: crop.id,
          plotId: p.id,
          plotCode: p.code,
          plotName: p.name,
          areaHa: p.areaHa,
          cropType: crop.cropType,
          growthStage: crop.growthStage,
          plantingDate: crop.plantingDate,
          expectedHarvestDate: crop.expectedHarvestDate,
          daysToHarvest: Math.max(0, Math.round((harvest - now) / 86400000)),
          waterRequirementMm: crop.waterRequirementMm,
          tempMin: crop.tempMin,
          tempMax: crop.tempMax,
          moistureMin: crop.moistureMin,
          moistureMax: crop.moistureMax,
          healthStatus: crop.healthStatus,
          riskLevel: p.state.riskLevel,
          stressIndex: p.state.stressIndex,
          estimatedYieldKg: crop.estimatedYieldKg,
          soilMoisture: p.state.soilMoisture,
          airTemperature: p.state.airTemperature,
          findings: p.findings
        };
      });
    return { crops, disclaimer: MODEL_DISCLAIMER };
  });
}
