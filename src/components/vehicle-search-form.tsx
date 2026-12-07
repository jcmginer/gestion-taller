import { SearchForm } from "./search-form";

/** Cuadro para buscar un vehículo por matrícula: lleva a la lista de vehículos (`/vehicles?q=…`). */
export function VehicleSearchForm() {
  return (
    <SearchForm
      action="/vehicles"
      id="vehicle-search"
      label="Buscar por matrícula"
      autoCapitalize="characters"
    />
  );
}
