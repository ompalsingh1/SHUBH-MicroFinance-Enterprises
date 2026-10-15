
const MAX_INSTALLMENTS = 10000;

const VALID_DURATION_UNITS = [
  "days",
  "weeks",
  "months",
  "years",
  "custom",
];

const VALID_FREQUENCIES = [
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "custom",
];

/**
 * Add calendar months while preserving the original anchor day.
 * Example: Jan 31 -> Feb 28 -> Mar 31.
 */
function addCalendarMonths(anchorDate, monthsToAdd) {
  const originalDay = anchorDate.getDate();
  const result = new Date(anchorDate);

  result.setDate(1);
  result.setMonth(result.getMonth() + monthsToAdd);

  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate();

  result.setDate(Math.min(originalDay, lastDay));

  return result;
}

/**
 * Add calendar years, preserving the original month and day
 * whenever possible. Leap-day dates are clamped when necessary.
 */
function addCalendarYears(anchorDate, yearsToAdd) {
  return addCalendarMonths(anchorDate, yearsToAdd * 12);
}

/**
 * Add fixed calendar days using local date arithmetic.
 * This avoids daylight-saving shifts caused by adding 24-hour
 * millisecond intervals.
 */
function addFixedDays(anchorDate, daysToAdd) {
  const result = new Date(anchorDate);
  result.setDate(result.getDate() + daysToAdd);
  return result;
}

/**
 * Calculate the exclusive end date of the loan duration.
 */
function getDurationEndDate(
  startDate,
  durationValue,
  durationUnit,
  customDays,
) {
  switch (durationUnit) {
    case "days":
      return addFixedDays(startDate, durationValue);

    case "weeks":
      return addFixedDays(startDate, durationValue * 7);

    case "months":
      return addCalendarMonths(startDate, durationValue);

    case "years":
      return addCalendarYears(startDate, durationValue);

    case "custom":
      return addFixedDays(
        startDate,
        durationValue * customDays,
      );

    default:
      throw new Error("Invalid duration unit");
  }
}

/**
 * Calculate an installment's due date from the original
 * schedule anchor, so short months do not shift future dates.
 */
function getDueDate(startDate, index, frequency, customDays) {
  switch (frequency) {
    case "daily":
      return addFixedDays(startDate, index);

    case "weekly":
      return addFixedDays(startDate, index * 7);

    case "monthly":
      return addCalendarMonths(startDate, index);

    case "yearly":
      return addCalendarYears(startDate, index);

    case "custom":
      return addFixedDays(startDate, index * customDays);

    default:
      throw new Error("Invalid repayment frequency");
  }
}

export function makeInstallments({
  totalPayable,
  durationValue,
  durationUnit,
  frequency,
  customDays,
  startDate,
}) {
  // Convert form/API numeric strings into numbers.
  const total = Number(totalPayable);
  const duration = Number(durationValue);

  const customInterval =
    customDays === "" || customDays == null
      ? null
      : Number(customDays);

  // Validate total payable.
  if (!Number.isFinite(total) || total <= 0) {
    throw new Error("Total payable must be greater than zero");
  }

  // Validate duration.
  if (!Number.isInteger(duration) || duration <= 0) {
    throw new Error("Duration must be a positive whole number");
  }

  // Validate duration unit and repayment frequency.
  if (!VALID_DURATION_UNITS.includes(durationUnit)) {
    throw new Error("Invalid duration unit");
  }

  if (!VALID_FREQUENCIES.includes(frequency)) {
    throw new Error("Invalid repayment frequency");
  }

  // Custom days are required for either custom duration
  // or custom repayment frequency.
  if (
    (durationUnit === "custom" || frequency === "custom") &&
    (!Number.isInteger(customInterval) || customInterval <= 0)
  ) {
    throw new Error(
      "Custom duration or frequency requires positive whole-number custom days",
    );
  }

  // Validate the start date.
  const start = new Date(startDate);

  if (Number.isNaN(start.getTime())) {
    throw new Error("Invalid loan start date");
  }

  // Calculate the exclusive end date.
  const endDate = getDurationEndDate(
    start,
    duration,
    durationUnit,
    customInterval,
  );

  if (
    Number.isNaN(endDate.getTime()) ||
    endDate <= start
  ) {
    throw new Error("Invalid loan duration");
  }

  // Convert money to integer paise/cents to avoid floating
  // point errors while distributing installment amounts.
  const totalCents = Math.round(total * 100);

  if (
    !Number.isSafeInteger(totalCents) ||
    totalCents <= 0
  ) {
    throw new Error("Total payable is outside the supported amount range");
  }

  // Count every scheduled due date strictly before the end date.
  // Index zero is the loan start date.
  let count = 0;

  for (let index = 0; index < MAX_INSTALLMENTS; index += 1) {
    const dueDate = getDueDate(
      start,
      index,
      frequency,
      customInterval,
    );

    if (dueDate >= endDate) {
      break;
    }

    count += 1;
  }

  if (count === 0) {
    throw new Error("No installments fit within the loan duration");
  }

  if (count === MAX_INSTALLMENTS) {
    const nextDueDate = getDueDate(
      start,
      MAX_INSTALLMENTS,
      frequency,
      customInterval,
    );

    if (nextDueDate < endDate) {
      throw new Error("Installment count exceeds the supported limit");
    }
  }

  // Divide the total into whole cents. The final installment
  // receives any remainder, ensuring the amounts add up exactly.
  const baseCents = Math.floor(totalCents / count);
  let remainingCents = totalCents;

  const installments = [];

  for (let index = 0; index < count; index += 1) {
    const amountCents =
      index === count - 1
        ? remainingCents
        : baseCents;

    remainingCents -= amountCents;

    installments.push({
      number: index + 1,
      dueDate: getDueDate(
        start,
        index,
        frequency,
        customInterval,
      ),
      amount: amountCents / 100,
      paidAmount: 0,
      status: "Pending",
    });
  }

  return installments;
}
