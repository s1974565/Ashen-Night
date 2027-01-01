// A named entry retains its own shape. A runtime id sees common fields plus the optional fields of each variant.
type Keys<Row> = Row extends unknown ? keyof Row : never;
type Value<Row, Key> = Row extends unknown ? Key extends keyof Row ? Row[Key] : never : never;

export type Variant<Row> = Pick<Row, keyof Row> & { [Key in Exclude<Keys<Row>, keyof Row>]?: Value<Row, Key> };

export type Catalog<Rows, Extra = {}> = {
  [Key in keyof Rows]: Rows[Key] & Variant<Rows[keyof Rows]> & Extra
} & Record<string, Variant<Rows[keyof Rows]> & Extra>;

// Give coordinates and min/max pairs a fixed length while inferring the individual fields of each recipe.
export type Tuning = number | string | boolean | null | undefined | [number, number] | Tuning[] | { [name: string]: Tuning };

export type FormationPool = 1 | 2 | 'mixed';
export type FormationOverride = { pool: FormationPool; basic: 'flyer' };
