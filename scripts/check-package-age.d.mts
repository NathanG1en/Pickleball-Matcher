export interface AgePolicy {
  readonly days: number;
  readonly exempt: ReadonlySet<string>;
}
export interface LockedPackage {
  readonly name: string;
  readonly version: string;
  readonly fromRegistry: boolean;
}
export function readAgePolicy(npmrc: string): AgePolicy;
export function lockedPackages(lockfileYaml: string): LockedPackage[];
export function findProblems(
  packages: readonly LockedPackage[],
  policy: AgePolicy,
  publishTimes: (name: string) => Promise<Readonly<Record<string, string>>>,
  now?: number,
): Promise<string[]>;
