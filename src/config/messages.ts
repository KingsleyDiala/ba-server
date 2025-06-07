export const messages = {
  alreadyBooked: "Der Termin ist bereits gebucht",
  fullyBooked: "Der Termin ist bereits ausgebucht.",
  timeBooked: "Zeitfenster ist nicht verfügbar",
  notFound: (record?: string) =>
    record ? `${record} nicht gefunden!` : "Eintrag nicht gefunden!",
  recordToUpdateNotFound: (id: any) =>
    `Eintrag nicht gefunden! Eintrag mit id kann nicht aktualisiert werden: ${id}.`,
  invalidId: "Ungültige oder fehlende ID's.",
  deleted: (options?: { isMultiple: boolean }) =>
    options && options.isMultiple === true
      ? "Einträge erfolgreich gelöscht!"
      : "Eintrag erfolgreich gelöscht!",
  idIsRequired: "ID ist erforderlich",
};
