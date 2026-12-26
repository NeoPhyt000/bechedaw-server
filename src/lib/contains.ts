// A MongoDB condition that matches text anywhere, ignoring upper and lower case.
// Characters like "(" have a special meaning in a regex, so they are escaped first.
export function contains(value: string) {
  return { $regex: value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
}
