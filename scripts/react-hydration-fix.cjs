/**
 * React's own fix for resuming a page it is taking over, brought to the
 * version inside Next 15.
 *
 * A page's data arrives in pieces. When React reaches a piece that is still
 * on its way, it waits and does that element again. The React in Next 15
 * forgets to step back first: it looks for the element among its own
 * children, finds something else, reports error 418 and draws the whole page
 * again. Which screen it hits depends only on timing; Home, with the most
 * data, was hit most.
 *
 * Next 16 carries a React that steps back. These lines are copied from it
 * (`replaySuspendedUnitOfWork`, next 16.5.3). Delete this file and its rule
 * in next.config.ts when Next is upgraded to 16: the build stops here if
 * React has changed, so it cannot be forgotten.
 */
const BEFORE = `    case 5:
      resetHooksOnUnwind(next);
    default:`;

const AFTER = `    case 5:
      resetHooksOnUnwind(next);
      var fiber = next;
      fiber === hydrationParentFiber &&
        (isHydrating
          ? (popToNextHostParent(fiber),
            5 === fiber.tag &&
              null != fiber.stateNode &&
              (nextHydratableInstance = fiber.stateNode))
          : (popToNextHostParent(fiber), (isHydrating = !0)));
    default:`;

module.exports = function reactHydrationFix(source) {
  if (source.split(BEFORE).length !== 2) {
    throw new Error(
      "scripts/react-hydration-fix.cjs no longer matches the React inside Next. If Next is now 16 or later, delete the file and its rule in next.config.ts.",
    );
  }
  return source.replace(BEFORE, () => AFTER);
};
