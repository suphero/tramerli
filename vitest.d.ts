// Registers @testing-library/jest-dom's matcher types (toBeInTheDocument,
// toHaveAttribute, …) globally for `tsc --noEmit`. The runtime registration
// happens in vitest.setup.ts, but that file is excluded from tsconfig, so the
// type augmentation must live in an included file.
import "@testing-library/jest-dom";
