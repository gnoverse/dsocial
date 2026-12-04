import { parseQEvalJson } from "@gno/utils/realm-queries";

const useGnoJsonParser = () => {
  const toJson = (data?: string) => parseQEvalJson(data ?? "");

  return {
    toJson,
  };
};

export default useGnoJsonParser;
