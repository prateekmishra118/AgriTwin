-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OPERATOR');

-- CreateEnum
CREATE TYPE "CropType" AS ENUM ('RICE', 'WHEAT', 'TOMATO', 'COTTON', 'MAIZE');

-- CreateEnum
CREATE TYPE "GrowthStage" AS ENUM ('SEEDLING', 'VEGETATIVE', 'FLOWERING', 'FRUITING', 'MATURE', 'HARVESTED');

-- CreateEnum
CREATE TYPE "HealthStatus" AS ENUM ('HEALTHY', 'WATER_STRESS', 'HEAT_STRESS', 'EXCESS_MOISTURE_RISK', 'CRITICAL');

-- CreateEnum
CREATE TYPE "SensorType" AS ENUM ('SOIL_MOISTURE', 'SOIL_TEMPERATURE', 'AIR_TEMPERATURE', 'HUMIDITY', 'RAINFALL', 'SOIL_PH', 'LIGHT_INTENSITY', 'WATER_LEVEL', 'ENERGY_CONSUMPTION');

-- CreateEnum
CREATE TYPE "SensorStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'FAULT');

-- CreateEnum
CREATE TYPE "ReadingStatus" AS ENUM ('NORMAL', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "IrrigationStatus" AS ENUM ('OFF', 'IRRIGATING', 'SCHEDULED');

-- CreateEnum
CREATE TYPE "IrrigationMode" AS ENUM ('OFF', 'AUTO', 'MANUAL');

-- CreateEnum
CREATE TYPE "IrrigationTrigger" AS ENUM ('AUTO', 'MANUAL', 'SCENARIO');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('CRITICAL', 'WARNING', 'INFO');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('LOW_SOIL_MOISTURE', 'HIGH_TEMPERATURE', 'HIGH_HUMIDITY', 'LOW_WATER_RESERVE', 'EXCESSIVE_WATER_USE', 'CROP_STRESS', 'ABNORMAL_SENSOR_READING');

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "SimulationStatus" AS ENUM ('DRAFT', 'RUN', 'APPLIED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'OPERATOR',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farms" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "total_area_ha" DOUBLE PRECISION NOT NULL,
    "reservoir_capacity_l" DOUBLE PRECISION NOT NULL DEFAULT 60000,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plots" (
    "id" TEXT NOT NULL,
    "farm_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area_ha" DOUBLE PRECISION NOT NULL,
    "soil_type" TEXT NOT NULL,
    "row_index" INTEGER NOT NULL,
    "col_index" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crops" (
    "id" TEXT NOT NULL,
    "plot_id" TEXT NOT NULL,
    "crop_type" "CropType" NOT NULL,
    "planting_date" TIMESTAMP(3) NOT NULL,
    "expected_harvest_date" TIMESTAMP(3) NOT NULL,
    "growth_stage" "GrowthStage" NOT NULL DEFAULT 'SEEDLING',
    "water_requirement_mm" DOUBLE PRECISION NOT NULL,
    "preferred_temp_min_c" DOUBLE PRECISION NOT NULL,
    "preferred_temp_max_c" DOUBLE PRECISION NOT NULL,
    "preferred_moisture_min" DOUBLE PRECISION NOT NULL,
    "preferred_moisture_max" DOUBLE PRECISION NOT NULL,
    "health_status" "HealthStatus" NOT NULL DEFAULT 'HEALTHY',
    "estimated_yield_kg" DOUBLE PRECISION,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sensors" (
    "id" TEXT NOT NULL,
    "plot_id" TEXT NOT NULL,
    "type" "SensorType" NOT NULL,
    "unit" TEXT NOT NULL,
    "normal_min" DOUBLE PRECISION NOT NULL,
    "normal_max" DOUBLE PRECISION NOT NULL,
    "status" "SensorStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_value" DOUBLE PRECISION,
    "last_reading_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sensors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sensor_readings" (
    "id" TEXT NOT NULL,
    "sensor_id" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "status" "ReadingStatus" NOT NULL DEFAULT 'NORMAL',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sensor_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digital_twin_states" (
    "id" TEXT NOT NULL,
    "plot_id" TEXT NOT NULL,
    "soil_moisture" DOUBLE PRECISION NOT NULL,
    "soil_temperature" DOUBLE PRECISION NOT NULL,
    "soil_ph" DOUBLE PRECISION NOT NULL,
    "air_temperature" DOUBLE PRECISION NOT NULL,
    "humidity" DOUBLE PRECISION NOT NULL,
    "rainfall" DOUBLE PRECISION NOT NULL,
    "recent_rainfall_mm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "light_intensity" DOUBLE PRECISION NOT NULL,
    "stress_index" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "irrigation_status" "IrrigationStatus" NOT NULL DEFAULT 'OFF',
    "crop_health" "HealthStatus" NOT NULL DEFAULT 'HEALTHY',
    "risk_level" "RiskLevel" NOT NULL DEFAULT 'LOW',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "digital_twin_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "irrigation_zones" (
    "id" TEXT NOT NULL,
    "plot_id" TEXT NOT NULL,
    "mode" "IrrigationMode" NOT NULL DEFAULT 'AUTO',
    "moisture_threshold" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "is_irrigating" BOOLEAN NOT NULL DEFAULT false,
    "water_used_total_l" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "irrigation_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "irrigation_events" (
    "id" TEXT NOT NULL,
    "zone_id" TEXT NOT NULL,
    "triggered_by" "IrrigationTrigger" NOT NULL,
    "started_by_user_id" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "duration_minutes" DOUBLE PRECISION,
    "water_used_l" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "irrigation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weather_readings" (
    "id" TEXT NOT NULL,
    "farm_id" TEXT NOT NULL,
    "temperature" DOUBLE PRECISION NOT NULL,
    "humidity" DOUBLE PRECISION NOT NULL,
    "rainfall" DOUBLE PRECISION NOT NULL,
    "wind_speed_kmh" DOUBLE PRECISION NOT NULL,
    "light_intensity" DOUBLE PRECISION NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weather_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL,
    "plot_id" TEXT NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "type" "AlertType" NOT NULL,
    "message" TEXT NOT NULL,
    "cause" TEXT,
    "trigger" TEXT,
    "value" DOUBLE PRECISION,
    "status" "AlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledged_at" TIMESTAMP(3),
    "acknowledged_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recommendations" (
    "id" TEXT NOT NULL,
    "plot_id" TEXT NOT NULL,
    "alert_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulations" (
    "id" TEXT NOT NULL,
    "plot_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "SimulationStatus" NOT NULL DEFAULT 'DRAFT',
    "temperature_change" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rainfall_change" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "irrigation_level" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "soil_moisture_override" DOUBLE PRECISION,
    "humidity_change" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "horizon_hours" INTEGER NOT NULL DEFAULT 24,
    "impact_reasons" TEXT[],
    "recommended_action" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ran_at" TIMESTAMP(3),
    "applied_at" TIMESTAMP(3),

    CONSTRAINT "simulations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_results" (
    "id" TEXT NOT NULL,
    "simulation_id" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "unit" TEXT,
    "current_value" DOUBLE PRECISION NOT NULL,
    "baseline_value" DOUBLE PRECISION NOT NULL,
    "simulated_value" DOUBLE PRECISION NOT NULL,
    "change_percent" DOUBLE PRECISION NOT NULL,
    "current_label" TEXT,
    "simulated_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "simulation_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "plots_farm_id_code_key" ON "plots"("farm_id", "code");

-- CreateIndex
CREATE INDEX "crops_plot_id_idx" ON "crops"("plot_id");

-- CreateIndex
CREATE INDEX "sensors_plot_id_idx" ON "sensors"("plot_id");

-- CreateIndex
CREATE UNIQUE INDEX "sensors_plot_id_type_key" ON "sensors"("plot_id", "type");

-- CreateIndex
CREATE INDEX "sensor_readings_sensor_id_timestamp_idx" ON "sensor_readings"("sensor_id", "timestamp");

-- CreateIndex
CREATE INDEX "sensor_readings_timestamp_idx" ON "sensor_readings"("timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "digital_twin_states_plot_id_key" ON "digital_twin_states"("plot_id");

-- CreateIndex
CREATE UNIQUE INDEX "irrigation_zones_plot_id_key" ON "irrigation_zones"("plot_id");

-- CreateIndex
CREATE INDEX "irrigation_events_zone_id_started_at_idx" ON "irrigation_events"("zone_id", "started_at");

-- CreateIndex
CREATE INDEX "weather_readings_farm_id_timestamp_idx" ON "weather_readings"("farm_id", "timestamp");

-- CreateIndex
CREATE INDEX "alerts_plot_id_type_status_idx" ON "alerts"("plot_id", "type", "status");

-- CreateIndex
CREATE INDEX "alerts_status_created_at_idx" ON "alerts"("status", "created_at");

-- CreateIndex
CREATE INDEX "recommendations_plot_id_idx" ON "recommendations"("plot_id");

-- CreateIndex
CREATE INDEX "simulations_plot_id_created_at_idx" ON "simulations"("plot_id", "created_at");

-- CreateIndex
CREATE INDEX "simulation_results_simulation_id_idx" ON "simulation_results"("simulation_id");

-- AddForeignKey
ALTER TABLE "plots" ADD CONSTRAINT "plots_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crops" ADD CONSTRAINT "crops_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "plots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sensors" ADD CONSTRAINT "sensors_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "plots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sensor_readings" ADD CONSTRAINT "sensor_readings_sensor_id_fkey" FOREIGN KEY ("sensor_id") REFERENCES "sensors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digital_twin_states" ADD CONSTRAINT "digital_twin_states_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "plots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irrigation_zones" ADD CONSTRAINT "irrigation_zones_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "plots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irrigation_events" ADD CONSTRAINT "irrigation_events_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "irrigation_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "irrigation_events" ADD CONSTRAINT "irrigation_events_started_by_user_id_fkey" FOREIGN KEY ("started_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weather_readings" ADD CONSTRAINT "weather_readings_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "plots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "plots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_alert_id_fkey" FOREIGN KEY ("alert_id") REFERENCES "alerts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "plots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_results" ADD CONSTRAINT "simulation_results_simulation_id_fkey" FOREIGN KEY ("simulation_id") REFERENCES "simulations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
