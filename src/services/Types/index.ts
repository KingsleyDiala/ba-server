// Re-export the Prisma-generated TrainingHoursType enum for backward compatibility
export { TrainingHoursType } from "@prisma/client";

// TrainingTestType enum - aligned with Prisma TrainingHoursType values
export enum TrainingTestType {
  Theory = "THEORY",
  Practical = "PRACTICAL",
}

export enum DrivingAppointmentTypes {
  BasicDrivingTask = "Grundfahraufgabe",
  PracticeDrive = "Übungsfahrt",
  HighwayDrive = "Autobahnfahrt",
  CountryDrive = "Überlandfahrt",
  NightDrive = "Nachtfahrt",
  GearShiftCompetence = "Schaltkompetenz",
  MissedLesson = "Fehlstunde",
  Instruction = "Unterweisung",
  SimulatorSession = "Simulatorstunde",
  ManualTraining = "Schaltstunde",
}

export enum DrivingTestPlanStatus {
  Scheduled = "Geplant",
  Completed = "Abgeschlossen",
  Cancelled = "Abgesagt",
  Postponed = "Aufgeschoben",
}

export enum TrainingTestAppointmentStatus {
  Pending = "Ausstehend",
  Failed = "Gescheitert",
  Passed = "Bestanden",
  Cancelled = "Abgesagt",
  Missed = "Verpasst",
}
export enum ExamStatus {
  SCHEDULED = "Geplant",
  COMPLETED = "Abgeschlossen",
  CANCELED = "Abgesagt",
  POSTPONED = "Aufgeschoben",
  ARCHIVED = "Archiviert",
}
