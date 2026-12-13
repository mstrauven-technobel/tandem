import { courseMaterialSearchContract } from './course-material-search.contract.js';
import { FakeCourseMaterialSearch } from './fake-course-material-search.js';

courseMaterialSearchContract(
  'FakeCourseMaterialSearch',
  (sections) => new FakeCourseMaterialSearch(sections),
);
