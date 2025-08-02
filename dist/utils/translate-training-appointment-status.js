const statusTranslations = {
    PLANNED: { de: "Geplant", en: "Planned" },
    COMPLETED: { de: "Abgeschlossen", en: "Completed" },
    CANCELLED: { de: "Abgesagt", en: "Cancelled" },
    PENDING: { de: "Ausstehend", en: "Pending" },
    PASSED: { de: "Bestanden", en: "Passed" },
    FAILED: { de: "Nicht bestanden", en: "Failed" },
};
export function translateTrainingAppointmentStatus(status, lang = "de") {
    const translation = statusTranslations[status];
    if (!translation)
        return status;
    return translation[lang];
}
//# sourceMappingURL=translate-training-appointment-status.js.map