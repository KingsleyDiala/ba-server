import axios from "axios";
export async function getAllCountriesService() {
    const response = await axios.get("https://restcountries.com/v3.1/all?fields=translations,flags");
    return response.data;
}
//# sourceMappingURL=countries.js.map