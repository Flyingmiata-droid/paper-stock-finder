// The words and input rules that the page's actions and the bridge's actions share.
export class ActionShapes {
  static TRACE = {
    name: "trace_company",
    description: "Look up what public records say happened to the company named on an old stock certificate. Returns the status, an opening line, the story with a source link per step, a caution and what to do next. Changes nothing. Call it before saying anything about a company, and again in each turn that needs it. Do not use it for a person's name.",
  };

  static ABOUT = {
    name: "about_the_records",
    description: "Say where the records come from, how many companies they cover and what this site can't tell. Call it when asked about sources, coverage, cost or limits.",
  };

  static INPUT = {
        type: "object",
        additionalProperties: false,
        required: ["name"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 120, description: "Company name as printed on the certificate. Never the name of a person." },
          state: { type: "string", maxLength: 24, description: "US state printed on the certificate, as two letters or a full name. Leave out if unknown." },
          year: { type: "string", maxLength: 4, description: "Four digit year printed on the certificate. Leave out if unknown." },
        },
      };

  static NOTHING = { type: "object", properties: {}, additionalProperties: false };
}
