// Where to go next. Every link was opened on 2026-12-30. States whose own unclaimed
// property page could not be opened that day use the national list instead.
export class NextSteps {
  static UNCLAIMED = {
    "AL": "https://unclaimed.alabama.gov/",
    "AZ": "https://azdor.gov/unclaimed-property",
    "CO": "https://unclaimedproperty.colorado.gov/",
    "CT": "https://ctbiglist.gov/",
    "DE": "https://unclaimedproperty.delaware.gov/",
    "DC": "https://unclaimedproperty.dc.gov/",
    "FL": "https://claimyourcashfl.gov/",
    "GA": "https://dor.georgia.gov/unclaimed-property",
    "HI": "https://budget.hawaii.gov/finance/unclaimedproperty/",
    "ID": "https://yourmoney.idaho.gov/",
    "IL": "https://icash.illinoistreasurer.gov/",
    "IN": "https://www.indianaunclaimed.gov/",
    "IA": "https://www.iowatreasurer.gov/for-citizens/great-iowa-treasure-hunt",
    "LA": "https://lacashclaim.org/",
    "ME": "https://www.maineunclaimedproperty.gov/",
    "MD": "https://www.claimitmd.gov/",
    "MA": "https://www.findmassmoney.gov/",
    "MI": "https://unclaimedproperty.michigan.gov/",
    "MS": "https://treasury.ms.gov/for-citizens/unclaimed-property/",
    "MO": "https://treasurer.mo.gov/UnclaimedProperty/en/",
    "NE": "https://treasurer.nebraska.gov/up/",
    "NH": "https://www.findnhmoney.gov/",
    "NJ": "https://www.nj.gov/treasury/unclaimed-property/",
    "NM": "https://www.tax.newmexico.gov/individuals/what-is-unclaimed-property/search-unclaimed-property/",
    "NY": "https://www.osc.ny.gov/unclaimed-funds?redirect=legacy",
    "NC": "https://www.nccash.gov/",
    "ND": "https://unclaimedproperty.nd.gov/",
    "OH": "https://com.ohio.gov/unfd/",
    "OR": "https://unclaimed.oregon.gov/",
    "RI": "https://www.findrimoney.gov/",
    "SC": "https://treasurer.sc.gov/what-we-do/for-citizens/unclaimed-property-program/",
    "SD": "https://southdakota.findyourunclaimedproperty.com/",
    "TN": "https://treasury.tn.gov/Unclaimed-Property/Claim-Unclaimed-Property/Find-Your-Missing-Money",
    "TX": "https://www.claimittexas.gov/",
    "UT": "https://mycash.utah.gov/",
    "VT": "https://www.vermonttreasurer.gov/content/unclaimed-property",
    "VA": "https://www.vamoneysearch.gov/",
    "WA": "https://ucp.dor.wa.gov/",
    "WI": "https://www.revenue.wi.gov/Pages/UnclaimedProperty/Home.aspx"
  };

  static NATIONAL = "https://unclaimed.org/search/";

  /**
   * List what a family can do with the answer, most useful first.
   *
   * :param status: "found", "possible" or "not_found".
   * :param state: Two letter state code from the certificate, or null.
   * :param stateName: The state's name, or null.
   * :return: Steps, each with do, why and an optional link and label.
   */
  static list(status, state, stateName) {
    const steps = [];
    if (status !== "found") {
      steps.push({
        do: "Check the name once more",
        why: "Copy it from the largest line on the front, with every word. Then look for a stamp or a second name on the back.",
      });
    }
    steps.push({
      do: "Find the transfer agent's name on the paper",
      why: "That is the office that kept the list of shareholders, often a bank. It can say whether the shares were ever exchanged or cancelled. If the company was taken over, ask the newer company who its transfer agent is.",
      url: "https://www.investor.gov/introduction-investing/investing-basics/glossary/old-stock-and-bond-certificates",
      label: "SEC guide to old certificates",
    });
    steps.push({
      do: state ? `Ask the ${stateName} office that registers companies` : "Ask the state office that registers companies",
      why: "The state printed on the certificate keeps the papers for mergers, new names and closings, even for very old companies. The national list links to each state's office.",
      url: "https://www.nass.org/business-services/corporate-registration",
      label: "State registration offices",
    });
    const own = state && NextSteps.UNCLAIMED[state];
    steps.push({
      do: "Search unclaimed property under the owner's name",
      why: "Shares and dividends nobody claimed are handed to a state. Search the state where the owner lived. It is free, and you do it yourself on the state's site.",
      url: NextSteps.NATIONAL,
      label: "Every state's official search",
      ...(own ? { also: { url: own, label: `${stateName}'s own search` } } : {}),
    });
    steps.push({
      do: "Ask a business librarian",
      why: "Large libraries keep printed directories of dead companies that never made it online.",
      url: "https://guides.bpl.org/oldstocks",
      label: "Boston Public Library guide",
      also: { url: "https://guides.loc.gov/historical-company-research", label: "Library of Congress guide" },
    });
    return steps;
  }
}
