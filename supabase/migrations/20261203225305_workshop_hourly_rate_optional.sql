-- Precio por hora del taller (issue #4).
--
-- La columna ya existía desde la creación de los talleres (obligatoria y con 45 € por defecto).
-- Se reutiliza en lugar de crear otra, pero pasa a ser opcional: el taller la fija en
-- «Ajustes del taller» y, si la deja vacía, las líneas de mano de obra empiezan sin precio.
-- Sin valor por defecto: un precio que el taller no ha elegido acabaría en sus presupuestos.
-- Los talleres que ya existen conservan el valor que tengan.

alter table public.workshops
  alter column default_hourly_rate_cents drop not null,
  alter column default_hourly_rate_cents drop default;

-- Mismo máximo que los precios de las líneas de las órdenes (999.999,99 €), como
-- MAX_PRICE_CENTS en src/lib/money.ts. El mínimo (>= 0) ya lo impone
-- workshops_default_hourly_rate_non_negative.
alter table public.workshops
  add constraint workshops_default_hourly_rate_max check (default_hourly_rate_cents <= 99999999);

comment on column public.workshops.default_hourly_rate_cents is
  'Precio por hora de la mano de obra, en céntimos y sin IVA. Opcional: se propone al añadir una línea de mano de obra.';
